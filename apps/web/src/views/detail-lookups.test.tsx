// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  WalletContext,
  type WalletContextType,
} from "../app/contexts/wallet-context";
import FetchManager from "../app/services/fetchManager";
import Block from "./block";
import Transaction from "./transaction";

vi.mock("react-helmet-async", () => ({ Helmet: () => null }));
vi.mock("../app/services/fetchManager", () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

const id = "a0b1c2d3".repeat(8);
const timestamp = "2026-04-25T00:00:00.500";
const block = {
  id,
  block_num: 100,
  timestamp,
  producer: "guild",
  transactions: [],
};
const actData = {
  account: "eosio.token",
  name: "transfer",
  data: {
    from: "alice",
    to: "bob",
    quantity: "0.00000001 WAX",
    memo: "Order 51",
  },
};
const get = vi.mocked(FetchManager.get);
const post = vi.mocked(FetchManager.post);
const setMultisig = vi.fn<WalletContextType["setMultisig"]>();
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  client.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

const flush = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });

async function render(path: string) {
  const wallet: Partial<WalletContextType> = { setMultisig };
  await act(async () =>
    root.render(
      <WalletContext.Provider value={wallet as WalletContextType}>
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/block/:id" element={<Block />} />
              <Route path="/transaction/:id" element={<Transaction />} />
              <Route path="/wallet/msig" element={<span>MSIG draft</span>} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </WalletContext.Provider>,
    ),
  );
  await flush();
}

function fact(label: string) {
  return Array.from(container.querySelectorAll("dt")).find(
    (dt) => dt.textContent === label,
  )?.nextElementSibling?.textContent;
}

test("shows the transfer and execution while finality is pending, copies the full ID and keeps MSIG separate", async () => {
  vi.setSystemTime(new Date("2026-04-25T00:00:12Z"));
  const write = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockResolvedValue(undefined);
  get.mockResolvedValue({
    executed: true,
    trx_id: id,
    actions: [
      {
        act: actData,
        block_num: 100,
        "@timestamp": timestamp,
        action_ordinal: 1,
        net_usage_words: 3,
      },
    ],
  });
  await render(`/transaction/${id}`);
  expect(fact("Execution")).toBe("Executed");
  expect(fact("Finality")).toContain("Pending");
  expect(fact("Amount")).toBe("0.00000001 WAX");
  expect(fact("NET usage")).toBe("24 bytes");
  expect(fact("Memo")).toBe("Order 51");
  expect(container.querySelector("time")?.textContent).toContain(
    "00:00:00.500 UTC",
  );
  for (const path of [
    "/account/alice",
    "/account/bob",
    "/account/eosio.token",
    "/block/100",
  ]) {
    expect(container.querySelector(`section a[href="${path}"]`)).toBeTruthy();
  }
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[aria-label="Copy transaction ID"]')
      .click(),
  );
  expect(write).toHaveBeenCalledWith(id);
  expect(container.querySelector('[role="status"]').textContent).toBe("Copied");
  expect(setMultisig).not.toHaveBeenCalled();
  await act(async () =>
    container.querySelector<HTMLButtonElement>(".block_detail button").click(),
  );
  const update = setMultisig.mock.calls[0][0];
  expect(
    typeof update === "function" &&
      update({ mode: false, walletTransaction: null }),
  ).toEqual({
    mode: true,
    walletTransaction: { type: "msig", actions: [actData] },
  });
  expect(container.textContent).toBe("MSIG draft");
});

test("a retry can return sparse history without inventing success, usage, time or finality", async () => {
  get.mockRejectedValueOnce(new Error("Timeout")).mockResolvedValueOnce({
    actions: [{ trx_id: id, act: actData }],
  });
  await render(`/transaction/${id}`);
  expect(container.querySelector('[role="alert"] h1').textContent).toBe(
    "Unable to load transaction",
  );
  await act(async () =>
    container.querySelector<HTMLButtonElement>('[role="alert"] button').click(),
  );
  await flush();
  expect(fact("Execution")).toBe("Unknown");
  expect(fact("Finality")).toBe("Unknown");
  expect(fact("CPU usage")).toBe("Unknown");
  expect(fact("From")).toBe("alice");
  expect(container.querySelector("time")).toBeNull();
});

test("keeps a non-executed result with actions distinct from an empty history lookup", async () => {
  get.mockResolvedValue({
    executed: false,
    trx_id: id,
    actions: [
      { act: actData, timestamp, action_ordinal: 1 },
      {
        act: {
          ...actData,
          data: { from: "bob", to: "carol", amount: 2, symbol: "TKN" },
        },
        action_ordinal: 2,
        creator_action_ordinal: 1,
      },
    ],
  });
  await render(`/transaction/${id}`);
  expect(fact("Execution")).toBe("Not executed");
  expect(container.querySelector("details")?.textContent).toContain("2 TKN");
  expect(fact("Actions")).toBe("1");
});

test("non-transfer lookups keep advanced data without showing a transfer", async () => {
  get.mockResolvedValue({
    executed: true,
    trx_id: id,
    actions: [
      {
        act: { account: "example", name: "noop" },
        account_ram_deltas: [{ account: "alice", delta: "-14" }],
      },
    ],
  });
  await render(`/transaction/${id}?tab=ram`);
  expect(fact("Amount")).toBeUndefined();
  expect(container.querySelector("#ram.active")?.textContent).toContain(
    "Released 14 Bytes",
  );
  expect(container.querySelector("#raw")?.textContent).toContain("noop");
});

test("shows zero only after an empty block loads and keeps the ID selectable if copy fails", async () => {
  let resolveBlock: (value: typeof block) => void;
  post.mockReturnValue(
    new Promise((resolve) => {
      resolveBlock = resolve;
    }),
  );
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
    new Error("Denied"),
  );
  await render("/block/100");
  expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
  expect(fact("Transactions")).toBeUndefined();
  await act(async () => resolveBlock(block));
  await flush();
  expect(fact("Transactions")).toBe("0");
  expect(fact("Actions")).toBe("0");
  expect(fact("CPU usage")).toBe("0 µs");
  expect(container.textContent).toContain("No transactions in this block.");
  expect(container.querySelector('a[href="/block/99"]')).toBeTruthy();
  expect(container.querySelector('a[href="/block/101"]')).toBeTruthy();
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[aria-label="Copy block ID"]')
      .click(),
  );
  expect(container.querySelector('[role="status"]').textContent).toContain(
    "Copy failed",
  );
  expect(container.querySelector("code").textContent).toBe(id);
});

test("ID-only block receipts remain linked and don't count as zero known actions", async () => {
  post.mockResolvedValue({
    ...block,
    transactions: [{ trx: id, net_usage_words: 0 }],
  });
  await render("/block/100");
  expect(fact("Actions")).toBe("Unknown");
  expect(fact("Transactions")).toBe("1");
  expect(fact("NET usage")).toBe("0 bytes");
  expect(container.querySelector(`a[href="/transaction/${id}"]`)).toBeTruthy();
});

test.each([
  [
    "/block/100",
    "Block not found",
    { data: { error: { name: "unknown_block_exception" } } },
  ],
  ["/block/100", "Unable to load block", { data: { status: 404 } }],
  [
    `/transaction/${id}`,
    "Transaction not found",
    { executed: false, actions: [] },
  ],
  [
    `/transaction/${id}`,
    "Unable to load transaction",
    { executed: true, actions: [] },
  ],
  [
    `/transaction/${id}`,
    "Unable to load transaction",
    { executed: true, trx_id: id, actions: [{}] },
  ],
])(
  "distinguishes lookup errors for %s as %s",
  async (path, expected, response) => {
    post.mockRejectedValue(response);
    get.mockResolvedValue(response);
    await render(path);
    expect(container.querySelector('[role="alert"] h1')?.textContent).toBe(
      expected,
    );
  },
);
