// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ABI } from "@wharfkit/antelope";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import config from "../../app/config";
import { i18n } from "../../app/i18n";
import type { HyperionActionsResponse } from "../../app/types/blockchain";
import Account from "./account";

const { getActions, getAbi, getRows, submitTransaction } = vi.hoisted(() => ({
  getActions: vi.fn(),
  getAbi: vi.fn(),
  getRows: vi.fn(),
  submitTransaction: vi.fn(),
}));
const health = vi.hoisted(() => vi.fn());
vi.mock("../../app/services/endpointHealth", () => ({
  checkEndpointHealth: health,
}));
vi.mock("react-helmet-async", () => ({ Helmet: () => null }));
vi.mock("../../app/contexts/wallet-context", async () => {
  const { createContext } = await import("react");
  return {
    WalletContext: createContext({
      tokenPrice: 0.5,
      submitTransaction,
      session: { actor: "alice", permission: "active" },
    }),
  };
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
    getTableRows: (params, signal) =>
      ["delband", "userres"].includes(params.table)
        ? Promise.resolve({ rows: [] })
        : getRows(params, signal),
    getTableByScope: async () => ({ rows: [] }),
    getAbi,
    getAccInfo: async () => ({}),
    getBalances: async () => ({
      balances: [{ contract: "eosio.token", currency: "WAX" }],
    }),
    getV2Creator: async () => ({}),
    getV2Actions: (account, params, options) => {
      if (!options) return getActions(account, params);
      if (!account)
        return Promise.resolve({ actions: [{ timestamp: params.after }] });
      const endpoint =
        options?.endpoint ?? Object.keys(config.endpoints.historyV2)[0];
      options?.onEndpointSuccess?.(endpoint);
      return getActions(account, params, { ...options, endpoint });
    },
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
  health.mockReset().mockImplementation(async () => ({
    coverage: "full",
    blocksBehind: 0,
    ping: 1,
    dataUntil: Date.now(),
  }));
  getAbi.mockReset().mockResolvedValue({ abi: {} });
  getRows.mockReset().mockResolvedValue({ rows: [] });
  submitTransaction.mockReset();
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
  localStorage.removeItem(
    "waxblock.portfolio." + config.network_type + "." + config.chain_id,
  );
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

test("tracks the viewed public account without changing the wallet or existing portfolio", async () => {
  const key =
    "waxblock.portfolio." + config.network_type + "." + config.chain_id;
  const existing = { name: "bob", label: "Trading" };
  localStorage.setItem(
    key,
    JSON.stringify({ accounts: [existing], hidden: true }),
  );
  await render();
  expect(find(".account-portfolio").textContent).toBe("Add to portfolio");
  await click(".account-portfolio");
  expect(JSON.parse(localStorage.getItem(key))).toEqual({
    accounts: [existing, { name: "eosio.token", label: "" }],
    hidden: true,
  });
  expect(find(".account-portfolio").getAttribute("href")).toBe("/portfolio");
  expect(find(".account-portfolio").textContent).toBe("View portfolio");
  await act(async () => vi.advanceTimersByTimeAsync(16));
  expect(document.activeElement).toBe(find(".account-portfolio"));
  expect(router.state.location.pathname).toBe("/account/eosio.token");
  expect(submitTransaction).not.toHaveBeenCalled();
  localStorage.removeItem(key);
  await act(async () => {
    window.dispatchEvent(new StorageEvent("storage", { key }));
  });
  expect(find(".account-portfolio").textContent).toBe("Add to portfolio");
});

test("keeps the account action available when storage fails and allows a retry", async () => {
  await render(false);
  const storage = localStorage;
  vi.stubGlobal("localStorage", {
    setItem: () => {
      throw new Error("Storage full");
    },
  });
  await click(".account-portfolio");
  expect(find(".account-heading [role=alert]").textContent).toContain(
    "Could not save",
  );
  vi.stubGlobal("localStorage", storage);
  await click("button.account-portfolio");
  expect(find(".account-heading [role=alert]")).toBeNull();
  expect(find(".account-portfolio").getAttribute("href")).toBe("/portfolio");
});

test("compact account keeps all tabs, filters and query parameters available", async () => {
  await render();
  expect(find("#account-sections").hidden).toBe(false);
  expect(container.querySelectorAll("#account-sections a")).toHaveLength(8);
  expect(find('#account-sections a[aria-current="page"]').textContent).toBe(
    "Transactions",
  );
  expect(
    find('#account-sections a[href$="#staked-from"]').getAttribute("href"),
  ).toContain("?nodeUrl=local");
  expect(find(".account-resources").getAttribute("aria-expanded")).toBe(
    "false",
  );
  await click(".account-resources");
  expect(container.textContent).toContain("Total staked");
  expect(find('[aria-label="RAM usage"]').getAttribute("value")).toBe("99.6");
  const dialog = find("#activity-filters") as HTMLDialogElement;
  expect(dialog.open).toBe(false);
  const toggle = ".activity-controls [aria-controls]";
  expect(find(toggle).textContent).toContain("Filters (1)");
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
  expect(dialog.open).toBe(true);
  expect(container.querySelectorAll(".cat_btns input")).toHaveLength(7);
  await click('.cat_btns input[value="Receive Token"]');
  expect(router.state.location.search).toBe("?nodeUrl=local");
  expect(getActions).toHaveBeenLastCalledWith(
    "eosio.token",
    expect.objectContaining({ "transfer.to": "eosio.token", skip: 0 }),
  );
  await click("#hide-small-balances");
  await click("#activity-filters .activity-controls button:last-child");
  expect(dialog.open).toBe(false);
  expect(find(toggle).textContent).toContain("Filters (3)");
  await click(toggle);
  await click('[aria-label="Reset filters"]');
  expect(find(toggle).textContent).toContain("Filters (1)");
  expect((find("#hide-small-balances") as HTMLInputElement).checked).toBe(
    false,
  );
});

test("analytics loads on demand and cancels when the range or tab changes", async () => {
  await render();
  expect(getActions).toHaveBeenCalledTimes(1);
  expect(getActions.mock.calls[0][1].before).toBeUndefined();
  const pending = pendingResponse();
  getActions.mockReturnValue(pending.promise);
  await click('#account-sections a[href$="#analytics"]');
  expect(router.state.location.search).toBe("?nodeUrl=local");
  expect(find(".activity-export")).toBeNull();
  const [, params, options] = getActions.mock.lastCall;
  expect(Date.parse(params.before) - Date.parse(params.after)).toBe(
    7 * 86400000,
  );
  await click('.account-analytics [role="group"] button:first-child');
  expect(options.signal.aborted).toBe(true);
  const [, next, { signal }] = getActions.mock.lastCall;
  expect(Date.parse(next.before) - Date.parse(next.after)).toBe(86400000);
  await click('#account-sections a[href$="#votes"]');
  expect(signal.aborted).toBe(true);
  pending.resolve({ actions: [transfer], total: { value: 5000 } });
  await flush();
  expect(getActions).toHaveBeenCalledTimes(3);
});

test("an analytics deep link does not query networks without history", async () => {
  const endpoints = config.endpoints.historyV2;
  try {
    config.endpoints.historyV2 = {};
    await router.navigate("/account/alice#analytics");
    await render();
    expect(find('#account-sections a[href$="#analytics"]')).toBeNull();
    expect(container.textContent).toContain(
      "Transaction history is unavailable on this network.",
    );
    expect(getActions).not.toHaveBeenCalled();
  } finally {
    config.endpoints.historyV2 = endpoints;
  }
});

test("analytics labels partial totals, preserves token precision and links to ranked accounts", async () => {
  await router.navigate("/account/alice#analytics");
  getActions
    .mockResolvedValueOnce({
      actions: [
        {
          ...transfer,
          timestamp: new Date(Date.now() - 60000).toISOString(),
          act: {
            ...transfer.act,
            data: { ...transfer.act.data, quantity: "90071992.54740993 WAX" },
          },
        },
      ],
      total: 2,
    })
    .mockRejectedValueOnce(new Error("Unavailable"));
  await render(false);
  expect(find(".account-analytics [role=status]").textContent).toContain(
    "Partial coverage",
  );
  expect(find(".analytics-totals > div:last-child dd").textContent).toBe(
    "-90,071,992.54740993 WAX",
  );
  expect(find('.analytics-rankings a[href="/account/bob"]').textContent).toBe(
    "bob",
  );
  expect(find(".analytics-intervals tbody").children).toHaveLength(7);
  expect(find(".analytics-intervals tbody tr").textContent).toContain(
    "Not scanned",
  );
  expect(find(".analytics-unavailable")).not.toBeNull();
  expect(find(".analytics-comparison")).toBeNull();
  const { after, before } = getActions.mock.calls[0][1];
  getActions.mockResolvedValueOnce({
    actions: [
      {
        ...transfer,
        trx_id: "second",
        timestamp: after,
        act: {
          ...transfer.act,
          data: { from: "bob", to: "alice", quantity: "90071994.54740993 WAX" },
        },
      },
    ],
    total: 2,
  });
  const endpoints = config.endpoints.historyV2;
  config.endpoints.historyV2 = { "https://fallback.example": 100 };
  try {
    await click(".analytics-more");
    expect(getActions.mock.lastCall[2].endpoint).toBe(
      Object.keys(endpoints)[0],
    );
    expect(getActions.mock.lastCall[1]).toMatchObject({
      after,
      before,
      skip: 1,
    });
    expect(find(".analytics-totals > div:last-child dd").textContent).toBe(
      "+2 WAX",
    );
    expect(
      find(".analytics-totals > div:last-child button").getAttribute(
        "aria-description",
      ),
    ).toBe("+2.00000000 WAX");
    expect(find(".analytics-unavailable")).toBeNull();
    expect(find(".analytics-more")).toBeNull();
    expect(find(".analytics-warning")).toBeNull();
    getActions.mockResolvedValueOnce({ actions: [] });
    await click(".analytics-refresh");
    expect(getActions.mock.lastCall[2].endpoint).toBe(
      "https://fallback.example",
    );
  } finally {
    config.endpoints.historyV2 = endpoints;
  }
  expect(container.textContent).toContain("No actions found.");
  expect(find(".analytics-totals")).toBeNull();
});

test("metric switches and partner sorting use the loaded history without refetching", async () => {
  await router.navigate("/account/alice#analytics");
  const timestamp = new Date(Date.now() - 60_000).toISOString();
  getActions.mockResolvedValueOnce({
    actions: [
      { ...transfer, timestamp, global_sequence: 1 },
      { ...transfer, timestamp, global_sequence: 2 },
      {
        ...transfer,
        timestamp,
        global_sequence: 3,
        act: {
          ...transfer.act,
          data: { from: "carol", to: "alice", quantity: "5.00000001 WAX" },
        },
      },
    ],
  });
  await render();
  const firstName = () => find(".analytics-partners tbody a").textContent;
  expect(firstName()).toBe("bob");
  expect(find(".analytics-rankings li").textContent).toContain("100%");
  await click(".analytics-partners thead th:nth-child(3) button");
  expect(firstName()).toBe("carol");
  await click(".analytics-partners thead th:nth-child(3) button");
  expect(firstName()).toBe("bob");
  await click(".analytics-activity button:nth-child(2)");
  const current = () => find(".analytics-intervals tbody tr:last-child");
  expect(current().children[1].textContent).toBe("5.00000001");
  expect(current().children[2].textContent).toBe("4");
  await click(".analytics-activity button:nth-child(3)");
  expect(current().children[1].textContent).toBe("+1.00000001");
  await click(".analytics-activity button:nth-child(4)");
  expect(current().children[1].textContent).toBe("3");
  expect(getActions).toHaveBeenCalledTimes(1);
});

test.each([true, false])(
  "comparison is opt-in and requires exact provider totals (verified=%s)",
  async (verified) => {
    vi.setSystemTime(new Date("2026-04-15T00:00:00.000Z"));
    await router.navigate("/account/alice#analytics");
    getActions
      .mockResolvedValueOnce({
        actions: [{ ...transfer, timestamp: "2026-04-14T12:00:00" }],
        total: { value: 1, relation: "eq" },
      })
      .mockResolvedValueOnce({
        actions: [
          {
            ...transfer,
            timestamp: "2026-04-06T12:00:00",
            act: {
              ...transfer.act,
              data: { ...transfer.act.data, quantity: "2.00000001 WAX" },
            },
          },
        ],
        total: verified ? 1 : undefined,
      });
    await render();
    expect(getActions).toHaveBeenCalledTimes(1);
    await click(".analytics-comparison summary");
    await flush();
    expect(getActions).toHaveBeenCalledTimes(2);
    expect(getActions.mock.lastCall[1].before).toBe("2026-04-07T23:59:59.999Z");
    if (verified) {
      expect(
        find(".analytics-comparison tbody tr:last-child td:last-child")
          .textContent,
      ).toBe("+0.00000001");
    } else {
      expect(find(".analytics-comparison table")).toBeNull();
      expect(find(".analytics-comparison [role=status]").textContent).toContain(
        "Could not verify",
      );
    }
  },
);

test("compact activity shows both parties and long data without a copy button", async () => {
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
  expect(find(".activity-action").textContent).toBe("eosio.token transfer");
  expect(find(".activity-list").textContent).not.toContain(id);
  expect(find(".activity-data .action-memo").textContent).toContain(
    transfer.act.data.memo,
  );
  expect(find(".activity-list details")).toBeNull();
  expect(find('[aria-label^="Copy transaction ID"]')).toBeNull();
});

test("desktop copies the full transaction ID", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  await render(false);
  await click('[aria-label^="Copy transaction ID"]');
  expect(writeText).toHaveBeenCalledWith(id);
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
  expect(find(".activity-date time").textContent).toBe("Jan 1 2020 12:34 UTC");
  await click(".activity-date button");
  expect(find(".activity-date time").textContent).toBe(
    "Jan 01 2020, 12:34:56 UTC",
  );
  expect(list.textContent).toContain("Time unavailable");
  expect(list.querySelector('a[href*="undefined"]')).toBeNull();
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
  expect(find("#account-sections").hidden).toBe(false);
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
  expect(find(".activity-data .action-assets a").getAttribute("href")).toBe(
    "/nft/" + account + "/123",
  );
  expect(find(".activity-data .action-memo").textContent).toContain("gift");
});

test("the WAX preset skips history filters, search and dates and keeps the transfer CSV", async () => {
  await render(false);
  await click('.cat_btns input[value="Vote"]');
  await enterText('[aria-label="Search this page"]', "unmatched");
  await click('.activity-controls button[aria-haspopup="dialog"]');
  await enterText(".export-dates label:first-child input", "2025-01-01T12:00");
  await click('.export-presets input[value="wax"]');
  expect((find(".export-dates input") as HTMLInputElement).value).toBe("");
  expect(find(".export-formats")).toBeNull();
  expect(find(".export-buttons").textContent).not.toContain("JSON");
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
  await click(".export-buttons button:last-child");
  expect(getActions).toHaveBeenLastCalledWith(
    "eosio.token",
    {
      limit: 500,
      skip: 0,
      sort: "desc",
      filter: "eosio.token:transfer",
    },
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  );
  expect(find(".history-export [role=alert]").textContent).toContain(
    "could not be confirmed",
  );
  expect(blobUrl).not.toHaveBeenCalled();
  await click(".history-export > .export-buttons button:last-child");
  const csv = await (blobUrl.mock.calls[0][0] as Blob).text();
  expect(csv.split("\r\n")[0]).toBe(
    '"Datetime","Sender","Receiver","WAX Amount","Memo"',
  );
  expect(csv).toContain('"\' =1+1"');
  expect(csv).toContain(
    '"2020-01-01T12:34:56","alice","bob","2.00000000","a ""quoted"" memo"',
  );
});

test("filtered export starts on the first page and applies local dates, token and search across pages", async () => {
  await render(false);
  await click(".search_token_btn");
  await click(".autocomplete-items button:nth-child(2)");
  await click('[aria-label="Next page"]');
  await enterText('[aria-label="Search this page"]', "lunch");
  await click('.activity-controls button[aria-haspopup="dialog"]');
  await click('.export-formats input[value="json"]');
  const start = "2024-02-03T12:30";
  const end = "2024-02-04T12:30";
  await enterText(".export-dates label:first-child input", end);
  await enterText(".export-dates label:last-child input", start);
  expect(
    (find(".export-buttons button:last-child") as HTMLButtonElement).disabled,
  ).toBe(true);
  await enterText(".export-dates label:first-child input", start);
  await enterText(".export-dates label:last-child input", end);
  const pending = pendingResponse();
  getActions
    .mockResolvedValueOnce({
      actions: Array.from({ length: 500 }, (_, index) => ({
        ...transfer,
        global_sequence: 509 - index,
      })),
      total: { value: 500, relation: "gte" },
    })
    .mockReturnValueOnce(pending.promise);
  const url = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:export");
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  await click(".export-buttons button:last-child");
  expect(find(".history-export [role=status]").textContent).toContain(
    "Actions checked 500 · Matches 0",
  );
  for (const [index, [, params]] of getActions.mock.calls.slice(-2).entries()) {
    expect(params).toMatchObject({
      skip: 0,
      ...(index && { global_sequence: "0-9" }),
      limit: 500,
      filter: "eosio.token:*",
      after: new Date(start).toISOString(),
      before: new Date(end).toISOString(),
    });
  }
  await act(async () =>
    pending.resolve({
      actions: ["OTHER", "WAX"].map((symbol, index) => ({
        ...transfer,
        global_sequence: index + 1,
        executed: false,
        act: {
          ...transfer.act,
          data: {
            ...transfer.act.data,
            memo: "Lunch",
            quantity: "2.00000000 " + symbol,
          },
        },
      })),
      total: 2,
    }),
  );
  expect(url).not.toHaveBeenCalled();
  expect(find(".export-preview").textContent).toContain("2.00000000 WAX");
  expect(find(".history-export [role=status]").textContent).toContain(
    "Unique transaction IDs 1",
  );
  const calls = getActions.mock.calls.length;
  await click(".history-export > .export-buttons button:last-child");
  expect(getActions).toHaveBeenCalledTimes(calls);
  const file = JSON.parse(await (url.mock.calls[0][0] as Blob).text());
  expect(file.complete).toBe(true);
  expect(file.actions).toHaveLength(1);
  expect(file.actions[0]).toMatchObject({
    trx_id: id,
    status: "not_executed",
    act: { data: { quantity: "2.00000000 WAX" } },
  });
  expect(router.state.location.search).toContain("page=2");
});

test("cancellation and account navigation abort pending downloads and ignore late pages", async () => {
  await render();
  const pending = pendingResponse();
  const url = vi.spyOn(URL, "createObjectURL");
  getActions
    .mockReturnValueOnce(pending.promise)
    .mockReturnValueOnce(pending.promise);
  await click('.activity-controls button[aria-haspopup="dialog"]:last-of-type');
  await click(".export-buttons button:nth-child(2)");
  const first = getActions.mock.lastCall[2].signal;
  await click(".export-buttons button");
  expect(first.aborted).toBe(true);
  expect(find(".history-export [role=status]").textContent).toContain(
    "cancelled",
  );
  await click(".export-buttons button:nth-child(2)");
  const second = getActions.mock.lastCall[2].signal;
  await act(async () => {
    await router.navigate("/account/bob#transactions");
  });
  await flush();
  expect(second.aborted).toBe(true);
  await act(async () => pending.resolve({ actions: [transfer] }));
  expect(url).not.toHaveBeenCalled();
});

test("short history and failures never present a successful complete download", async () => {
  await render(false);
  const link = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  getActions
    .mockResolvedValueOnce({ actions: [transfer], total: 900 })
    .mockResolvedValueOnce({ error: "unavailable" })
    .mockResolvedValueOnce({ actions: [], total: 0 });
  await click('.activity-controls button[aria-haspopup="dialog"]');
  await click(".export-buttons button:nth-child(2)");
  expect(find(".history-export [role=alert]").textContent).toContain(
    "Incomplete results",
  );
  expect(link).not.toHaveBeenCalled();
  await click(".history-export > .export-buttons button:last-child");
  await click(".history-export > .export-buttons button:nth-child(2)");
  expect((link.mock.instances[0] as HTMLAnchorElement).download).toBe(
    "eosio.token_transactions_incomplete.csv",
  );
  await click(".export-buttons button:nth-child(2)");
  expect(find(".history-export [role=alert]").textContent).toContain(
    "Could not prepare",
  );
  await click(".export-buttons button:nth-child(2)");
  expect(find(".history-export [role=status]").textContent).toContain(
    "No matches",
  );
  expect(link).toHaveBeenCalledTimes(1);
});

test("bookkeeping preview warns about provider coverage and uses local calendar shortcuts", async () => {
  vi.setSystemTime(new Date(2024, 2, 15, 12));
  health.mockResolvedValue({
    coverage: "partial",
    dataSince: Date.parse("2023-01-01T00:00:00Z"),
    blocksBehind: 125,
  });
  await render(false);
  await click('.activity-controls button[aria-haspopup="dialog"]');
  expect(find(".export-provider").textContent).toContain("Partial history");
  expect(find(".export-provider").textContent).toContain("125 blocks behind");
  await click('.export-presets input[value="bookkeeping"]');
  await click(".export-shortcuts button:nth-child(2)");
  getActions.mockResolvedValueOnce({
    actions: [
      {
        ...transfer,
        act: {
          ...transfer.act,
          data: { ...transfer.act.data, from: "eosio.token" },
        },
      },
    ],
    total: 1,
  });
  await click(".export-buttons button[type=submit]");
  expect(getActions.mock.lastCall[1]).toMatchObject({
    filter: "*:transfer",
    after: new Date(2024, 1, 1).toISOString(),
    before: new Date(new Date(2024, 2, 1).getTime() - 1).toISOString(),
  });
  expect(find(".export-preview").textContent).toContain("-2.00000000 WAX");
  expect(find(".history-export > p[role=alert]").textContent).toContain(
    "could not be confirmed",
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
  await render(false);
  await click('[aria-label^="Copy transaction ID"]');
  expect(find(".activity-id code").textContent).toBe(id);
  expect(find(".activity-id [role=status]").textContent).toContain(
    "Copy unavailable",
  );
});

function pendingResponse<T = HyperionActionsResponse>() {
  let resolve!: (response: T) => void;
  const promise = new Promise<T>((finish) => {
    resolve = finish;
  });
  return { promise, resolve };
}

const enterText = async (selector: string, value: string) => {
  const input = find(selector);
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await flush();
};

test("desktop narrows multiple categories and clears only the contract constraint", async () => {
  await render(false);
  await click('.cat_btns input[value="Account"]');
  await click('.cat_btns input[value="Vote"]');
  const union = getActions.mock.lastCall[1].filter;
  expect(union).toContain("eosio.msig:approve");
  expect(union).toContain("eosio:voteproducer");
  await enterText('[name="contract_code"]', " EOSIO.MSIG ");
  await enterText('[name="contract_action"]', " APPROVE ");
  await click('.cont_filter button[type="submit"]');
  expect(getActions.mock.lastCall[1].filter).toBe("eosio.msig:approve");
  await enterText('[name="contract_action"]', "transfer");
  const calls = getActions.mock.calls.length;
  await click('.cont_filter button[type="submit"]');
  expect(getActions).toHaveBeenCalledTimes(calls);
  expect(find(".activity-results").textContent).toContain("cannot match");
  await click('.activity-controls button[aria-haspopup="dialog"]');
  expect(
    (find('.export-presets input[value="history"]') as HTMLInputElement)
      .disabled,
  ).toBe(true);
  expect(
    (find('.export-presets input[value="wax"]') as HTMLInputElement).checked,
  ).toBe(true);
  await click(".export-buttons button:first-child");
  await click('[aria-label="Clear contract and action"]');
  expect(getActions.mock.lastCall[1].filter).toBe(union);
});

test("mobile Done narrows transfers and reset clears page, drafts and picker", async () => {
  await render();
  const toggle = ".activity-controls [aria-controls]";
  await click(toggle);
  await click('.cat_btns input[value="Send Token"]');
  await enterText('[name="contract_code"]', " EOSIO.TOKEN ");
  await click("#activity-filters .activity-controls button:last-child");
  expect(getActions.mock.lastCall[1]).toMatchObject({
    filter: "eosio.token:transfer",
    "transfer.from": "eosio.token",
  });
  await click('[aria-label="Next page"]');
  expect(router.state.location.hash).toBe("#transactions");
  await click(toggle);
  await click(".search_token_btn");
  await enterText("#tokenInput", "wax");
  await click(".wb-date-range-trigger");
  await click('[aria-label="Reset filters"]');
  expect(router.state.location.search).toBe("?nodeUrl=local");
  expect(find(".wb-date-range-popup")).toBeNull();
  expect(find("#tokenInput")).toBeNull();
  expect((find('[name="contract_code"]') as HTMLInputElement).value).toBe("");
  expect(getActions.mock.lastCall[1]).toEqual({
    limit: 100,
    skip: 0,
    track: true,
    sort: "desc",
  });
});

test("token symbols and search narrow the current page without losing navigation", async () => {
  getActions.mockResolvedValue({
    actions: [
      {
        ...transfer,
        act: { ...transfer.act, data: { ...transfer.act.data, symbol: "" } },
      },
      {
        ...transfer,
        global_sequence: 1,
        act: {
          account: "eosio.token",
          name: "open",
          data: { symbol: "8,WAX" },
        },
      },
      {
        ...transfer,
        global_sequence: 2,
        act: {
          ...transfer.act,
          data: { ...transfer.act.data, quantity: "5 OTHER" },
        },
      },
    ],
    total: { value: 204 },
  });
  await render(false);
  await click(".search_token_btn");
  await click(".autocomplete-items button:nth-child(2)");
  expect(getActions.mock.lastCall[1].filter).toBe("eosio.token:*");
  expect(container.querySelectorAll(".activity-results tbody tr")).toHaveLength(
    2,
  );
  await click('[aria-label="Next page"]');
  const calls = getActions.mock.calls.length;
  await enterText('[aria-label="Search this page"]', "missing");
  expect(find(".activity-results").textContent).toContain("hidden by filters");
  expect(router.state.location.search).toContain("page=2");
  expect(getActions).toHaveBeenCalledTimes(calls);
  await click('[aria-label="Reset filters"]');
  expect(router.state.location.search).toBe("?nodeUrl=local");
});

test("late responses cannot change the new filter total and refresh reads a fresh count", async () => {
  const pending = pendingResponse();
  getActions
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValue({ actions: [transfer], total: { value: 201 } });
  await render(false);
  await click('.cat_btns input[value="Vote"]');
  await act(async () => pending.resolve({ actions: [], total: { value: 1 } }));
  await flush();
  await click('[aria-label="Next page"]');
  expect(getActions.mock.lastCall[1].skip).toBe(100);
  getActions.mockResolvedValueOnce({
    actions: [transfer],
    total: { value: 101 },
  });
  await click('[aria-label="Refresh actions"]');
  expect((find('[aria-label="Next page"]') as HTMLButtonElement).disabled).toBe(
    true,
  );
});

test("invalid history payloads are errors and a successful retry can be empty", async () => {
  getActions
    .mockResolvedValueOnce({ error: "unavailable" })
    .mockResolvedValueOnce({ actions: [] });
  await render();
  expect(find(".activity-results [role=alert]")).not.toBeNull();
  expect(find(".activity-results [role=status]")).toBeNull();
  await click('[aria-label="Refresh actions"]');
  expect(find(".activity-results [role=status]").textContent).toBe(
    "No actions found.",
  );
});

test("account navigation drops old filters and ignores a late result", async () => {
  await render();
  const pending = pendingResponse();
  getActions
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValue({ actions: [], total: { value: 0 } });
  await click(".activity-controls [aria-controls]");
  await click('.cat_btns input[value="Vote"]');
  await act(async () => {
    await router.navigate("/account/bob?nodeUrl=local#transactions");
  });
  await flush();
  await flush();
  expect(getActions).toHaveBeenLastCalledWith("bob", {
    sort: "desc",
    track: true,
    limit: 100,
    skip: 0,
  });
  await act(async () =>
    pending.resolve({ actions: [transfer], total: { value: 301 } }),
  );
  await flush();
  expect(find(".activity-list")).toBeNull();
  expect(find(".activity-pages")).toBeNull();
  expect(find(".activity-results [role=status]").textContent).toBe(
    "No actions found.",
  );
});

test("deep links use sequence windows for lower-bound totals and retain first-page navigation", async () => {
  await router.navigate(
    "/account/eosio.token?nodeUrl=local&page=101#transactions",
  );
  getActions
    .mockResolvedValueOnce({
      actions: [transfer],
      total: { value: 10000, relation: "gte" },
    })
    .mockResolvedValueOnce({
      actions: [{ global_sequence: "9007199254740994" }],
    })
    .mockResolvedValueOnce({ actions: [], total: { value: 0 } });
  await render();
  expect(getActions.mock.calls[1][1]).toMatchObject({ skip: 9999, limit: 1 });
  expect(getActions.mock.lastCall[1]).toMatchObject({
    global_sequence: "0-9007199254740993",
    skip: 0,
    limit: 100,
  });
  expect(find('[aria-label="Last page"]')).toBeNull();
  await click('[aria-label="First page"]');
  expect(router.state.location.search).toBe("?nodeUrl=local");
  expect(router.state.location.hash).toBe("#transactions");
});

const tokenAbi: Partial<ABI.Def> = {
  actions: ["transfer", "close"].map((name) => ({
    name,
    type: name,
    ricardian_contract: "",
  })),
  tables: ["accounts", "stat"].map((name) => ({
    name,
    type: name,
    index_type: "i64",
    key_names: [],
    key_types: [],
  })),
  structs: [
    {
      name: "transfer",
      base: "",
      fields: [
        { name: "from", type: "name" },
        { name: "to", type: "name" },
        { name: "quantity", type: "asset" },
        { name: "memo", type: "string" },
      ],
    },
    {
      name: "close",
      base: "",
      fields: [
        { name: "owner", type: "name" },
        { name: "symbol", type: "symbol" },
      ],
    },
  ],
};

const selectContractItem = async (value: string) => {
  if (find(".contract-query") || find(".contract-tables"))
    await click(".contract-picker button");
  const link = [
    ...document.querySelectorAll<HTMLAnchorElement>(".contract-options a"),
  ].find((el) => el.textContent === value);
  await act(async () => link.click());
  await flush();
};

test("contract deep links distinguish a missing ABI, a failed refresh and empty sections", async () => {
  getAbi
    .mockResolvedValueOnce({ account_name: "eosio.token" })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ abi: { version: "eosio::abi/1.2" } });
  await router.navigate("/account/eosio.token#contract-tables");
  await render();
  expect(container.textContent).toContain("no published ABI");
  await click(".contract-heading button");
  expect(find(".contract-explorer [role=alert]").textContent).toContain(
    "Could not load",
  );
  await click(".contract-heading button");
  expect(container.textContent).toContain("no tables");
  await click('a[href$="#contract-actions"]');
  expect(container.textContent).toContain("no actions");
  expect(getRows).not.toHaveBeenCalled();
  await click('a[href$="#contract-abi"]');
  expect(find(".wb-json-viewer").textContent).toContain("eosio::abi/1.2");
});

test.each([true, false])(
  "loads the next page with the exact cursor, reverse=%s",
  async (reverse) => {
    getAbi.mockResolvedValue({ abi: tokenAbi });
    const cursor = "16514424251759411200";
    getRows
      .mockResolvedValueOnce({
        rows: [{ id: 1, active: false }],
        more: true,
        next_key: cursor,
      })
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({
        rows: [{ active: true, id: 2, note: null }],
        more: true,
        next_key: cursor,
      });
    await router.navigate(
      `/account/eosio.token?nodeUrl=local&code=other&table=accounts&scope=alice&lower_bound=1&upper_bound=18446744073709551615&limit=2&reverse=${reverse}#contract-tables`,
    );
    await render();
    await flush();
    const initial = {
      code: "eosio.token",
      table: "accounts",
      scope: "alice",
      lower_bound: "1",
      upper_bound: "18446744073709551615",
      limit: 2,
      reverse,
    };
    expect(getRows.mock.calls[0][0]).toEqual(initial);
    await click(".contract-results + button");
    expect(getRows.mock.lastCall[0]).toEqual({
      ...initial,
      [reverse ? "upper_bound" : "lower_bound"]: cursor,
    });
    expect(find(".contract-results").textContent).toContain("false");
    await click(".contract-results ~ button");
    expect(
      [...container.querySelectorAll(".contract-results tbody td")].map(
        (td) => td.textContent,
      ),
    ).toEqual(["1", "1", "false", "—", "2", "2", "true", "null"]);
    expect(find(".contract-results ~ button")).toBeNull();
    await click(".contract-query button[type=submit]");
    expect(getRows.mock.lastCall[0]).toEqual(initial);
    expect(find(".contract-results")).toBeNull();
    expect(container.textContent).toContain("No rows found");
  },
);

test("table navigation cancels late reads and restores URL parameters through browser history", async () => {
  getAbi.mockResolvedValue({ abi: tokenAbi });
  const pending = pendingResponse<{ rows: { id: string }[] }>();
  getRows
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValue({ rows: [{ id: "current" }] });
  await router.navigate(
    "/account/eosio.token?nodeUrl=local&table=gone#contract-tables",
  );
  await render();
  expect(getRows).not.toHaveBeenCalled();
  await selectContractItem("accounts");
  expect(container.textContent).toContain("Loading rows");
  const signal = getRows.mock.lastCall[1];
  await selectContractItem("stat");
  expect(signal.aborted).toBe(true);
  pending.resolve({ rows: [{ id: "stale" }] });
  await flush();
  expect(find(".contract-results").textContent).toContain("current");
  expect(container.textContent).not.toContain("stale");
  await enterText('.contract-query input[inputmode="numeric"]', "0");
  expect(find(".contract-results")).toBeNull();
  expect(find(".contract-explorer [role=alert]")).not.toBeNull();
  await enterText('.contract-query input[inputmode="numeric"]', "3");
  const order = ".contract-query button[data-reverse]";
  expect(find(order).textContent).toBe("Ascending");
  await click(order);
  expect(find(order).textContent).toBe("Descending");
  await click(".contract-query button[type=submit]");
  expect(router.state.location.search).toContain("nodeUrl=local");
  expect(getRows.mock.lastCall[0]).toMatchObject({
    table: "stat",
    limit: 3,
    reverse: true,
  });
  await act(async () => router.navigate(-1));
  await flush();
  expect(getRows.mock.lastCall[0]).toMatchObject({
    table: "stat",
    limit: 10,
    reverse: false,
  });
});

test("action navigation discards old edits and only submits the explicitly reviewed payload", async () => {
  getAbi.mockImplementation(async () => ({
    account_name: "eosio.token",
    abi: structuredClone(tokenAbi),
  }));
  await router.navigate(
    "/account/eosio.token?nodeUrl=local&action=transfer#contract-actions",
  );
  await render();
  await enterText('[name="memo"]', "discard");
  await selectContractItem("close");
  expect(router.state.location.search).toContain("nodeUrl=local");
  await act(async () => router.navigate(-1));
  await flush();
  expect((find('[name="memo"]') as HTMLInputElement).value).toBe("");
  const data = {
    from: "alice",
    to: "bob",
    quantity: "2.00000000 WAX",
    memo: "9007199254740993",
  };
  for (const [field, value] of Object.entries(data))
    await enterText(`[name="${field}"]`, value);
  getAbi.mockRejectedValueOnce(new Error("offline"));
  await click(".contract-actions button[type=submit]");
  expect(find(".contract-explorer [role=alert]").textContent).toContain(
    "Could not refresh",
  );
  expect(find(".contract-review")).toBeNull();
  expect((find('[name="memo"]') as HTMLInputElement).value).toBe(data.memo);
  await click(".contract-actions button[type=submit]");
  expect(submitTransaction).not.toHaveBeenCalled();
  expect(find(".contract-review").textContent).toContain("alice@active");
  expect(JSON.parse(find(".contract-review pre").textContent)).toEqual(data);
  await click(".contract-review button:last-child");
  expect(submitTransaction).toHaveBeenCalledExactlyOnceWith({
    type: "contractAction",
    actions: [
      {
        account: "eosio.token",
        name: "transfer",
        data,
        actionStruct: expect.any(Object),
      },
    ],
  });
  getAbi.mockResolvedValue({
    abi: {
      ...tokenAbi,
      structs: [
        {
          name: "transfer",
          base: "",
          fields: [{ name: "memo", type: "string" }],
        },
      ],
    },
  });
  await click(".contract-actions button[type=submit]");
  expect(find(".contract-review")).toBeNull();
  expect(container.textContent).toContain("ABI changed");
  expect((find('[name="memo"]') as HTMLInputElement).value).toBe("");
  expect(submitTransaction).toHaveBeenCalledTimes(1);
});

test("cells copy directly and the row menu retains hidden fields in the full JSON", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(writeText);
  const row = {
    asset_id: "18446744073709551615",
    collection_name: "demo",
    schema_name: "card",
    template_id: 1,
    ram_payer: "alice",
    backed_tokens: ["1.00000000 WAX"],
  };
  getAbi.mockResolvedValue({ abi: { tables: [{ name: "assets" }] } });
  getRows.mockResolvedValue({ rows: [row] });
  await router.navigate(
    "/account/atomicassets?scope=alice&nodeUrl=local#contract",
  );
  await render();
  await flush();
  expect(find("#account-sections [aria-current]").textContent).toBe("Contract");
  expect(container.querySelectorAll(".contract-results th")).toHaveLength(7);
  expect(find(".contract-results tbody td:last-child").textContent).toContain(
    "1.00000000 WAX",
  );
  await click(".contract-row-tools button[aria-expanded]");
  await click(".contract-columns label:last-of-type input");
  await click('[aria-label="Copy query link"]');
  const link = new URL(writeText.mock.lastCall[0]);
  expect(link.hash).toBe("#contract-tables");
  expect(Object.fromEntries(link.searchParams)).toMatchObject({
    nodeUrl: "local",
    table: "assets",
    scope: "alice",
    code: "atomicassets",
  });
  await click('[title="Copy asset_id"]');
  expect(writeText).toHaveBeenLastCalledWith(row.asset_id);
  expect(find(".copy-message").textContent).toBe("Copied asset_id");
  writeText.mockRejectedValueOnce(new Error("Clipboard unavailable"));
  await click('[title="Copy collection_name"]');
  expect(find(".copy-message").textContent).toBe("Copy failed");
  const selectRowAction = async (label: string) => {
    await click('[aria-label="Row 1 actions"]');
    const item = [
      ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ].find((element) => element.textContent.trim() === label);
    await act(async () => item.click());
    await flush();
  };
  await selectRowAction("Copy row JSON");
  expect(JSON.parse(writeText.mock.lastCall[0])).toEqual(row);
  await selectRowAction("View JSON");
  expect(JSON.parse(find("dialog[open] pre").textContent)).toEqual(row);
  expect(container.querySelectorAll(".contract-results tbody tr")).toHaveLength(
    1,
  );
  await click('dialog[open] [aria-label="Close"]');
  expect(find("dialog[open]")).toBeNull();
  await click(".contract-columns button");
  expect(container.querySelectorAll(".contract-results th")).toHaveLength(7);
  expect(getRows).toHaveBeenCalledTimes(1);
});

test("searches action names and round-trips an array of structs through JSON before review", async () => {
  const abi: Partial<ABI.Def> = {
    actions: [
      { name: "record", type: "record", ricardian_contract: "" },
      ...tokenAbi.actions,
    ],
    structs: [
      {
        name: "record",
        base: "",
        fields: [{ name: "assets", type: "asset_row[]" }],
      },
      {
        name: "asset_row",
        base: "",
        fields: [
          { name: "id", type: "uint64" },
          { name: "memo", type: "string" },
        ],
      },
      ...tokenAbi.structs,
    ],
  };
  getAbi.mockResolvedValue({ abi });
  await router.navigate("/account/atomicassets#contract-actions");
  await render(false);
  await enterText('aside [type="search"]', "REC");
  expect(container.querySelectorAll(".contract-options a")).toHaveLength(1);
  await selectContractItem("record");
  await click(".array-editor > button");
  await click(".array-editor > button");
  await enterText('[name="assets[1].id"]', "18446744073709551615");
  await enterText('[name="assets[1].memo"]', "false");
  await click('[aria-label="Remove assets[0]"]');
  const toggle = ".contract-editor .contract-buttons button:last-child";
  await click(toggle);
  const data = { assets: [{ id: "18446744073709551615", memo: "false" }] };
  const raw = find(".contract-json textarea") as HTMLTextAreaElement;
  expect(JSON.parse(raw.value)).toEqual(data);
  const editJson = async (value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )!.set!.call(raw, value);
      raw.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  await editJson('{"assets":[{"id":18446744073709551615,"memo":"false"}]}');
  await click(".contract-editor button[type=submit]");
  expect(find(".contract-editor [role=alert]").textContent).toContain(
    "Quote large integers",
  );
  expect(find(".contract-review")).toBeNull();
  await editJson(JSON.stringify(data));
  await click(toggle);
  expect((find('[name="assets[0].id"]') as HTMLInputElement).value).toBe(
    "18446744073709551615",
  );
  await click(".contract-editor button[type=submit]");
  expect(JSON.parse(find(".contract-review pre").textContent)).toEqual(data);
  expect(submitTransaction).not.toHaveBeenCalled();
});

test("opens a linked ABI struct and searches by field without losing account parameters", async () => {
  getAbi.mockResolvedValue({ abi: tokenAbi });
  await router.navigate(
    "/account/eosio.token?nodeUrl=local&definition=actions%3Atransfer#contract-abi",
  );
  await render();
  await click('.abi-body p a[href$="#contract-abi"]');
  expect(router.state.location.search).toContain("nodeUrl=local");
  expect(find(".abi-body dl").textContent).toContain("quantity");
  await enterText('[aria-label="Search definitions"]', "symbol");
  expect(container.querySelectorAll(".abi-definition")).toHaveLength(1);
  expect(find(".abi-definition strong").textContent).toBe("close");
});

test("translates ABI labels while retaining the selected definition and type link", async () => {
  getAbi.mockResolvedValue({ abi: tokenAbi });
  await router.navigate(
    "/account/eosio.token?definition=actions%3Atransfer#contract-abi",
  );
  await render();
  i18n.addResourceBundle("de", "translation", {
    account: { abiActions: "Aktionen", type: "<type/> als Typ" },
  });
  try {
    await act(async () => {
      await i18n.changeLanguage("de");
    });
    const section = find(".abi-tools select") as HTMLSelectElement;
    expect(section.value).toBe("actions");
    expect(section.options[section.selectedIndex].textContent).toContain(
      "Aktionen",
    );
    expect(find(".abi-definition small").textContent).toBe("Aktionen");
    expect(find(".abi-body p").textContent).toBe("transfer als Typ");
    await click('.abi-body p a[href$="#contract-abi"]');
    expect(
      new URLSearchParams(router.state.location.search).get("definition"),
    ).toBe("structs:transfer");
    expect(find(".abi-body dl").textContent).toContain("quantity");
  } finally {
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    i18n.removeResourceBundle("de", "translation");
  }
});
