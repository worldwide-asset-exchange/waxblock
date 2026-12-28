// @vitest-environment happy-dom
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import config from "../app/config";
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
const otherId = "b".repeat(64);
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
  vi.stubEnv("VITE_HISTORY_ENDPOINTS", "https://history.example");
  vi.useFakeTimers();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  client.clear();
  onlineManager.setOnline(true);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const flush = (ms = 1) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

async function render(path: string) {
  const wallet: Partial<WalletContextType> = { setMultisig };
  await act(async () =>
    root.render(
      <WalletContext value={wallet as WalletContextType}>
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={[path]}>
            <Link
              to={`/transaction/${otherId}`}
              aria-label="Next transaction"
            />
            <Routes>
              <Route path="/transaction" element={<Transaction />} />
              <Route path="/block/:id" element={<Block />} />
              <Route path="/transaction/:id" element={<Transaction />} />
              <Route path="/wallet/msig" element={<span>MSIG draft</span>} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </WalletContext>,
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
  get
    .mockResolvedValueOnce({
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
    })
    .mockResolvedValueOnce({
      chain_id: config.chain_id,
      head_block_num: 110,
      head_block_time: new Date().toISOString(),
      last_irreversible_block_num: 99,
    });
  await render(`/transaction/${id}`);
  await flush();
  expect(fact("Execution")).toBe("Executed");
  expect(fact("Finality")).toContain("Pending");
  expect(container.querySelector(".chain-summary").textContent).not.toContain(
    "WAX",
  );
  expect(container.querySelector("#actions").textContent).toContain(
    "0.00000001 WAX",
  );
  expect(fact("NET usage")).toBe("24 bytes");
  expect(container.querySelector("#actions").textContent).toContain("Order 51");
  expect(container.querySelector("time")?.textContent).toContain(
    "00:00:00.500 UTC",
  );
  for (const path of [
    "/account/alice",
    "/account/bob",
    "/account/eosio.token",
  ]) {
    expect(container.querySelector(`#actions a[href="${path}"]`)).toBeTruthy();
  }
  expect(container.querySelector('section a[href="/block/100"]')).toBeTruthy();
  const copyButton =
    container.querySelector<HTMLButtonElement>(".chain-id button");
  expect(copyButton.textContent).toBe("Copy transaction ID");
  await act(async () => copyButton.click());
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
  get.mockRejectedValue(new Error("Timeout"));
  await render(`/transaction/${id}`);
  expect(container.textContent).toContain("Retrying");
  await flush(60_000);
  expect(get).toHaveBeenCalledTimes(3);
  expect(container.querySelector('[role="alert"] h1').textContent).toBe(
    "Unable to load transaction",
  );
  get.mockResolvedValueOnce({ actions: [{ trx_id: id, act: actData }] });
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[role="alert"] > button')
      .click(),
  );
  await flush();
  expect(fact("Execution")).toBe("Unknown");
  expect(fact("Finality")).toBe("Unknown");
  expect(fact("CPU usage")).toBe("Unknown");
  expect(container.querySelector("#actions").textContent).toContain(
    "From alice to bob",
  );
  expect(container.querySelector("time")).toBeNull();
});

test("rechecks a recent miss and stops as soon as history contains the requested transaction", async () => {
  vi.stubEnv(
    "VITE_HISTORY_ENDPOINTS",
    "https://one.example,https://two.example,https://three.example",
  );
  get
    .mockResolvedValueOnce({ executed: false, trx_id: id })
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce({
      executed: true,
      trx_id: id,
      actions: [{ act: actData }],
    });
  post.mockResolvedValue({ state: "IN_BLOCK" });
  await render(`/transaction/${id}`);
  expect(container.textContent).toContain("Waiting for history");
  expect(container.querySelector("code").textContent).toBe(id);
  expect(fact("Execution")).toBeUndefined();
  expect(fact("Finality")).toBeUndefined();
  await flush(2000);
  await flush();
  expect(fact("Execution")).toBe("Executed");
  expect(container.textContent).toContain("0.00000001 WAX");
  await flush(60_000);
  expect(get.mock.calls.map(([endpoint]) => endpoint)).toEqual([
    "https://one.example",
    "https://two.example",
    "https://three.example",
  ]);
  expect(post).toHaveBeenCalledOnce();
});

test.each([
  ["LOCALLY_APPLIED", "Transaction pending"],
  ["IRREVERSIBLE", "Transaction history delayed"],
  ["FAILED", "Transaction reported as failed"],
  ["FORKED_OUT", "Transaction forked out"],
  ["UNKNOWN", "Transaction not found"],
])(
  "keeps the ID and reports %s after bounded retries",
  async (state, title) => {
    get.mockResolvedValue({ executed: false, actions: [] });
    post.mockResolvedValue({ state });
    await render(`/transaction/${id}`);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    await flush(60_000);
    expect(get).toHaveBeenCalledTimes(3);
    expect(post).toHaveBeenCalledTimes(state === "IRREVERSIBLE" ? 1 : 3);
    expect(container.querySelector('[role="alert"] h1').textContent).toBe(
      title,
    );
    expect(container.querySelector("code").textContent).toBe(id);
    expect(fact("Execution")).toBeUndefined();
    expect(fact("Finality")).toBeUndefined();
  },
);

test("later partial-index misses don't erase an unresolved outage", async () => {
  vi.stubEnv(
    "VITE_HISTORY_ENDPOINTS",
    "https://one.example,https://two.example,https://three.example,https://four.example,https://five.example,https://six.example",
  );
  get
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValue({ executed: false, trx_id: id });
  await render(`/transaction/${id}`);
  await flush(60_000);
  expect(get).toHaveBeenCalledTimes(6);
  expect(container.querySelector("h1").textContent).toBe(
    "Unable to load transaction",
  );
});

test("skips unsupported RPCs and rechecks a forked transaction for inclusion", async () => {
  const nodes = ["one", "two", "three", "four", "five"].map(
    (name) => `https://${name}.example`,
  );
  vi.stubEnv("VITE_RPC_ENDPOINTS", nodes.join(","));
  get.mockResolvedValue({ executed: false, trx_id: id });
  for (let i = 0; i < 3; i++)
    post.mockRejectedValueOnce({ data: { status: 404 } });
  post
    .mockResolvedValueOnce({ state: "FORKED_OUT" })
    .mockResolvedValue({ state: "IN_BLOCK" });
  await render(`/transaction/${id}`);
  await flush(2100);
  expect(container.querySelector("h1").textContent).toContain("forked out");
  await flush(60_000);
  expect(post.mock.calls.map(([endpoint]) => endpoint)).toEqual(nodes);
  expect(container.querySelector("h1").textContent).toBe(
    "Transaction history delayed",
  );
});

test.each(["in flight", "retrying"])(
  "changing IDs cancels a lookup while %s",
  async (phase) => {
    let finish: (response: unknown) => void;
    get
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      )
      .mockResolvedValue({
        executed: false,
        trx_id: otherId,
        actions: [{ act: actData }],
      });
    if (phase === "retrying") finish({ executed: false, actions: [] });
    await render(`/transaction/${id}`);
    const signal = get.mock.calls[0][1].signal;
    expect(container.querySelector("code").textContent).toBe(id);
    await act(async () =>
      container
        .querySelector<HTMLAnchorElement>('a[aria-label="Next transaction"]')
        .click(),
    );
    await flush();
    expect(signal.aborted).toBe(true);
    finish({ executed: true, trx_id: id, actions: [{ act: actData }] });
    await flush(60_000);
    expect(get).toHaveBeenCalledTimes(2);
    expect(container.querySelector("code").textContent).toBe(otherId);
    expect(fact("Execution")).toBe("Not executed");
    expect(container.textContent).not.toContain(id);
  },
);

test.each([
  ["/transaction", "Transaction ID required"],
  ["/transaction/abc", "Invalid transaction ID"],
])("does not query providers for %s", async (path, title) => {
  onlineManager.setOnline(false);
  await render(path);
  expect(container.querySelector("h1").textContent).toBe(title);
  expect(get).not.toHaveBeenCalled();
  expect(post).not.toHaveBeenCalled();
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
  expect(container.querySelector("#actions").textContent).not.toContain(
    "carol",
  );
  await act(async () =>
    container.querySelector<HTMLAnchorElement>('a[href="#traces"]').click(),
  );
  expect(container.querySelector("#traces.active")?.textContent).toContain(
    "carol",
  );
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
  expect(container.querySelector("#actions").textContent).toContain(
    "Data unavailable",
  );
  expect(container.querySelector("#ram.active")?.textContent).toContain(
    "Released 14 Bytes",
  );
  await act(async () =>
    container.querySelector<HTMLAnchorElement>('a[href="#raw"]').click(),
  );
  expect(container.querySelector("#raw.active")?.textContent).toContain("noop");
});

test("renders custom tokens, NFT links and unrecognized action data in order", async () => {
  const assetId = "1234567890123456789";
  const longMemo = "x".repeat(256);
  const actions = [
    {
      account: "exampletoken",
      name: "transfer",
      data: {
        from: "alice",
        to: "bob",
        amount: "2.5000",
        symbol: "TKN",
        memo: longMemo,
        reference: "custom transfer metadata",
      },
      authorization: [{ actor: "alice", permission: "active" }],
    },
    {
      account: "atomicassets",
      name: "transfer",
      data: {
        from: "bob",
        to: "alice",
        asset_ids: [assetId, "42", "43", "44"],
      },
    },
    {
      account: "simpleassets",
      name: "transfer",
      data: { from: "alice", to: "bob", assetids: ["101"] },
    },
    { account: "custom", name: "transfer", data: { ref: "different payload" } },
    { account: "eosio", name: "claimrewards", data: { owner: "guild" } },
    { account: "custom", name: "other", data: { note: "unrecognized action" } },
  ];
  get.mockResolvedValue({
    executed: true,
    trx_id: id,
    actions: actions.map((act, index) => ({ act, action_ordinal: index + 1 })),
  });
  await render(`/transaction/${id}`);
  const rows = container.querySelectorAll("#actions ol > li");
  expect(rows[0].querySelector(".action-contract")?.textContent).toBe(
    "exampletoken::transfer",
  );
  expect(rows[0].textContent).toContain("2.5000 TKN");
  expect(rows[0].textContent).toContain("alice@active");
  expect(rows[0].querySelector("details")?.textContent).toContain(longMemo);
  expect(rows[0].textContent).toContain("custom transfer metadata");
  expect(rows[1].textContent).toContain("4 NFTs");
  expect(
    rows[1].querySelector(`a[href="/nft/atomicassets/${assetId}"]`),
  ).toBeTruthy();
  expect(rows[2].querySelector('a[href="/nft/simpleassets/101"]')).toBeTruthy();
  expect(rows[3].textContent).toContain("different payload");
  expect(rows[4].textContent).toContain("claimed validator rewards");
  expect(rows[5].textContent).toContain("unrecognized action");
  expect(container.querySelector(".chain-summary").textContent).not.toContain(
    "alice",
  );
});

test("paginates hundreds of actions without mounting hidden traces or truncating MSIG", async () => {
  const actions = Array.from({ length: 203 }, (_, i) => ({
    act: { ...actData, data: { ...actData.data, memo: `Payment ${i + 1}` } },
    action_ordinal: i + 1,
  }));
  get.mockResolvedValue({ executed: true, trx_id: id, actions });
  await render(`/transaction/${id}`);
  expect(fact("Actions")).toBe("203");
  expect(container.querySelectorAll("#actions ol > li")).toHaveLength(20);
  expect(container.querySelector("#traces table")).toBeNull();
  expect(container.querySelector("#raw .wb-json-viewer")).toBeNull();
  const last = Array.from(
    container.querySelectorAll<HTMLButtonElement>("#actions button"),
  ).find((button) => button.textContent === "11");
  await act(async () => last.click());
  expect(container.querySelectorAll("#actions ol > li")).toHaveLength(3);
  expect(container.querySelector("#actions").textContent).toContain(
    "Payment 203",
  );
  await act(async () =>
    container.querySelector<HTMLButtonElement>(".chain-heading button").click(),
  );
  const update = setMultisig.mock.calls[0][0];
  expect(
    typeof update === "function" &&
      update({ mode: false, walletTransaction: null }).walletTransaction
        .actions,
  ).toHaveLength(203);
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
  const copyButton =
    container.querySelector<HTMLButtonElement>(".chain-id button");
  expect(copyButton.textContent).toBe("Copy block ID");
  await act(async () => copyButton.click());
  expect(container.querySelector('[role="status"]').textContent).toContain(
    "Copy failed",
  );
  expect(container.querySelector("code").textContent).toBe(id);
});

test("ID-only block receipts remain linked and don't count as zero known actions", async () => {
  get.mockResolvedValueOnce({
    chain_id: config.chain_id,
    head_block_num: 110,
    head_block_time: new Date().toISOString(),
    last_irreversible_block_num: 100,
  });
  post.mockResolvedValue({
    ...block,
    transactions: [{ trx: id, net_usage_words: 0 }],
  });
  await render("/block/100");
  await flush();
  expect(fact("Finality")).toBe("Irreversible");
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
    "Unable to load transaction",
    { executed: true, actions: [] },
  ],
])(
  "distinguishes lookup errors for %s as %s",
  async (path, expected, response) => {
    post.mockRejectedValue(response);
    get.mockResolvedValue(response);
    await render(path);
    await flush(10_000);
    expect(container.querySelector('[role="alert"] h1')?.textContent).toBe(
      expected,
    );
  },
);
