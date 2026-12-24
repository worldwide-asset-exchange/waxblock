// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import config from "../../app/config";
import Account from "./account";

const getActions = vi.hoisted(() => vi.fn());
vi.mock("react-helmet-async", () => ({ Helmet: () => null }));
vi.mock("../../app/contexts/wallet-context", async () => {
  const { createContext } = await import("react");
  return { WalletContext: createContext({ tokenPrice: 0.5 }) };
});
vi.mock("../../app/services/blockchainApiManager", () => ({
  default: {
    getInfo: async () => ({
      chain_id: config.chain_id,
      head_block_time: new Date().toISOString(),
      head_block_num: 110,
      last_irreversible_block_num: 100,
    }),
    getAccount: async () => ({
      account_name: "eosio.token",
      created: "2020-01-01T00:00:00",
      ram_usage: 996,
      ram_quota: 1000,
    }),
    getTableRows: async () => ({ rows: [] }),
    getAbi: async () => ({ abi: {} }),
    getAccInfo: async () => ({}),
    getBalances: async () => ({
      balances: [{ contract: "eosio.token", currency: "WAX" }],
    }),
    getV2Creator: async () => ({}),
    getV2Actions: getActions,
  },
}));

const id = "abc12345".repeat(8);
const transfer = {
  trx_id: id,
  timestamp: "2020-01-01T12:34:56",
  act: {
    account: "eosio.token",
    name: "transfer",
    data: {
      from: "alice",
      to: "bob",
      quantity: "2.00000000 WAX",
      memo: "f".repeat(200),
    },
  },
};

let client: QueryClient;
let container: HTMLDivElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;
const find = (selector: string) =>
  container.querySelector<HTMLElement>(selector);
const flush = async () => act(async () => vi.advanceTimersByTimeAsync(5));
const click = async (selector: string) => {
  await act(async () => find(selector).click());
  await flush();
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  getActions
    .mockReset()
    .mockResolvedValue({ actions: [transfer], total: { value: 1200000000 } });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  router = createMemoryRouter(
    [{ path: "/account/:account", element: <Account /> }],
    { initialEntries: ["/account/eosio.token?nodeUrl=local#transactions"] },
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  router.dispose();
  client.clear();
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const render = async (compact = true) => {
  vi.stubGlobal("matchMedia", () => ({
    matches: compact,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  );
  await flush();
};

test("compact account keeps all tabs, filters and query parameters available", async () => {
  await render();
  expect(find(".account-tabs").hidden).toBe(true);
  await click('[aria-controls="account-sections"]');
  expect(find(".account-tabs").hidden).toBe(false);
  expect(container.querySelectorAll(".account-tabs a")).toHaveLength(9);
  expect(find('.account-tabs a[aria-current="page"]').textContent).toBe(
    "Transactions",
  );
  expect(
    find('.account-tabs a[href$="#staked-from"]').getAttribute("href"),
  ).toContain("?nodeUrl=local");
  await click('.account-tabs a[aria-current="page"]');
  expect(find(".account-tabs").hidden).toBe(true);
  expect(document.activeElement).toBe(
    find('[aria-controls="account-sections"]'),
  );
  expect(find(".account-resources").getAttribute("aria-expanded")).toBe(
    "false",
  );
  await click(".account-resources");
  expect(container.textContent).toContain("Total staked");
  expect(find('[aria-label="RAM usage"]').getAttribute("aria-valuenow")).toBe(
    "99.6",
  );
  expect(find("#activity-filters").hidden).toBe(true);
  const toggle = ".activity-controls [aria-controls]";
  expect(find(toggle).textContent).toContain("Filters (1)");
  expect(find('[aria-label="Reset filters"]')).toBeNull();
  expect(container.querySelectorAll(".activity-pages")).toHaveLength(1);
  expect(find(".activity-list + .activity-pages")).not.toBeNull();
  await click('[aria-label="Next page"]');
  expect(container.querySelectorAll(".activity-pages")).toHaveLength(2);
  expect(router.state.location.search).toBe("?nodeUrl=local&page=2");
  expect(getActions).toHaveBeenLastCalledWith(
    "eosio.token",
    expect.objectContaining({ skip: 100, limit: 100 }),
  );
  await click(toggle);
  expect(find("#activity-filters").hidden).toBe(false);
  expect(container.querySelectorAll(".cat_btns input")).toHaveLength(7);
  await click('.cat_btns input[value="Receive Token"]');
  expect(router.state.location.search).toBe("?nodeUrl=local");
  expect(getActions).toHaveBeenLastCalledWith(
    "eosio.token",
    expect.objectContaining({ "transfer.to": "eosio.token", skip: 0 }),
  );
  await click("#hide-small-balances");
  await click(toggle);
  expect(find(toggle).textContent).toContain("Filters (3)");
  await click(toggle);
  await click('[aria-label="Reset filters"]');
  expect(find(toggle).textContent).toContain("Filters (1)");
  expect((find("#hide-small-balances") as HTMLInputElement).checked).toBe(
    false,
  );
});

test("shows both parties for contract activity, copies the full ID and expands long data", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  await render();
  expect(find(".activity-transfer strong").textContent).toBe("2.00000000 WAX");
  expect(
    [...container.querySelectorAll(".activity-transfer a")].map(
      (a) => a.textContent,
    ),
  ).toEqual(["alice", "bob"]);
  expect(find('.activity-transfer [aria-label="to"]')).not.toBeNull();
  expect(find(".activity-id a").getAttribute("href")).toBe(
    "/transaction/" + id,
  );
  expect(find(".activity-data")).toBeNull();
  await click('[aria-label^="Copy transaction ID"]');
  expect(writeText).toHaveBeenCalledWith(id);
  await click('[aria-label="View data"]');
  expect(find(".activity-data").textContent).toContain("eosio.token transfer");
  expect(find(".activity-data").textContent).toContain(id);
  expect(find(".activity-data").textContent).toContain(transfer.act.data.memo);
  await click('[aria-label="Hide data"]');
  expect(find(".activity-data")).toBeNull();
});

test("refresh accepts alternate timestamps and amounts and tolerates omitted fields", async () => {
  await render();
  getActions.mockResolvedValueOnce({
    actions: [
      {
        "@timestamp": transfer.timestamp,
        act: {
          ...transfer.act,
          data: {
            from: "alice",
            to: "eosio.token",
            amount: 0.12,
            symbol: "WAX",
          },
        },
      },
      {
        act: {
          ...transfer.act,
          data: { from: "eosio.token", to: "bob", quantity: "1 WAX" },
        },
      },
      { act: { account: "eosio", name: "voteproducer" } },
    ],
  });
  await click('[aria-label="Refresh actions"]');
  await click(".activity-controls [aria-controls]");
  await click("#activity-filters #dates-in-utc");
  const list = find(".activity-list");
  expect(list.textContent).toContain("Received 0.12 WAX from alice");
  expect(list.textContent).toContain("Sent 1 WAX to bob");
  expect(list.textContent).toContain("12:34:56 UTC");
  expect(list.textContent).toContain("Time unavailable");
  expect(list.querySelector('a[href*="undefined"]')).toBeNull();
  await click('.activity-list li:last-child [aria-label="View data"]');
  expect(list.textContent).toContain("Data unavailable");
});

test.each([true, false])(
  "uses block height for history status with compact layout %s",
  async (compact) => {
    getActions.mockResolvedValueOnce({
      actions: [101, 100, undefined].map((block_num, global_sequence) => ({
        ...transfer,
        block_num,
        global_sequence,
      })),
    });
    await render(compact);
    await flush();
    const rows = container.querySelectorAll(".activity-id");
    const selector = 'button[aria-label="Transaction finality"]';
    const description = (row: Element) =>
      document.getElementById(
        row.querySelector(selector)!.getAttribute("aria-describedby")!,
      )?.textContent;
    expect(description(rows[0])).toBe("Pending irreversibility");
    expect(rows[1].querySelector(selector)).toBeNull();
    expect(description(rows[2])).toBe("Finality unavailable");
  },
);

test("desktop retains the four-column table and visible filters", async () => {
  await render(false);
  expect(find(".account-tabs").hidden).toBe(false);
  expect(container.querySelectorAll(".pagination")).toHaveLength(2);
  expect(find("#activity-filters").hidden).toBe(false);
  expect(container.querySelectorAll(".activity-results th")).toHaveLength(4);
  expect(find(".activity-results tbody").textContent).toContain(
    transfer.act.data.memo,
  );
  expect(find(".activity-list")).toBeNull();
  expect(find(".account-resources")).toBeNull();
});

test.each([
  ["atomicassets", "asset_ids"],
  ["simpleassets", "assetids"],
])("shows NFT quantities and links for %s on mobile", async (account, ids) => {
  getActions.mockResolvedValueOnce({
    actions: [
      {
        ...transfer,
        act: {
          account,
          authorization: [{ actor: "alice", permission: "active" }],
          name: "transfer",
          data: {
            from: "alice",
            to: "eosio.token",
            [ids]: ["123", "456"],
            memo: "gift",
          },
        },
      },
    ],
  });
  await render();
  expect(find(".activity-transfer").textContent).toContain(
    "Received 2 NFTs from alice",
  );
  await click('[aria-label="View data"]');
  expect(find(".activity-data .action-assets a").getAttribute("href")).toBe(
    "/nft/" + account + "/123",
  );
  expect(find(".activity-data .action-memo").textContent).toContain("gift");
});

test("WAX CSV uses the existing transfer query and accepts alternate provider fields", async () => {
  await render();
  getActions.mockResolvedValueOnce({
    actions: [
      {
        "@timestamp": transfer.timestamp,
        act: {
          ...transfer.act,
          data: { ...transfer.act.data, memo: 'a "quoted" memo' },
        },
      },
      {
        ...transfer,
        act: { ...transfer.act, data: { ...transfer.act.data, memo: " =1+1" } },
      },
    ],
  });
  const blobUrl = vi
    .spyOn(URL, "createObjectURL")
    .mockReturnValue("blob:download");
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  await click(".activity-toolbar .activity-export button");
  expect(getActions).toHaveBeenLastCalledWith("eosio.token", {
    limit: 500,
    skip: 0,
    sort: "desc",
    filter: "eosio.token:transfer",
  });
  const csv = await (blobUrl.mock.calls[0][0] as Blob).text();
  expect(csv).toContain('"\' =1+1"');
  expect(csv).toContain(
    '"2020-01-01T12:34:56","alice","bob","2.00000000","a ""quoted"" memo"',
  );
});

test("pages through full batches without a reported total or a fictitious last page", async () => {
  getActions
    .mockResolvedValueOnce({
      actions: Array.from({ length: 100 }, (_, global_sequence) => ({
        ...transfer,
        global_sequence,
      })),
    })
    .mockResolvedValue({ actions: [transfer] });
  await render();
  expect(find('[aria-label="Last page"]')).toBeNull();
  await click('[aria-label="Next page"]');
  expect(getActions).toHaveBeenLastCalledWith(
    "eosio.token",
    expect.objectContaining({ skip: 100 }),
  );
  expect(find(".activity-pages").textContent).toContain("Page 2");
  expect((find('[aria-label="Next page"]') as HTMLButtonElement).disabled).toBe(
    true,
  );
  expect(find(".activity-id a").textContent).toBe(id.slice(0, 8));
});

test("clipboard denial leaves a selectable full transaction ID", async () => {
  vi.stubGlobal("navigator", {
    clipboard: { writeText: vi.fn().mockRejectedValue(new Error("Denied")) },
  });
  await render();
  await click('[aria-label^="Copy transaction ID"]');
  expect(find(".activity-id code").textContent).toBe(id);
  expect(find(".activity-id [role=status]").textContent).toContain(
    "Copy unavailable",
  );
});
