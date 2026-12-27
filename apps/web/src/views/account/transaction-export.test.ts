// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from "vitest";

import BlockchainApiManager from "../../app/services/blockchainApiManager";
import type {
  HyperionAction,
  HyperionActionsResponse,
} from "../../app/types/blockchain";
import { prepareHistoryExport, type ExportFormat } from "./transaction-export";

const transfer: HyperionAction = {
  trx_id: "01ab".repeat(16),
  "@timestamp": "2026-01-02T03:04:05.000",
  act: {
    account: "eosio.token",
    name: "transfer",
    data: {
      quantity: "9007199254.74099100 WAX",
      amount: 1,
      from: "alice",
      to: "bob",
      memo: "hello",
    },
  },
};

const page = (data: HyperionActionsResponse) =>
  new Response(JSON.stringify(data));
const run = (format: ExportFormat, request: Record<string, string> = {}) =>
  prepareHistoryExport(
    { account: "alice", request, filterAction: () => true },
    format,
    new AbortController().signal,
    vi.fn(),
  );
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("preserves exact numeric provider tokens, raw data and distinct execution statuses", async () => {
  const memo = String.raw`Escaped \ "0.125" 9007199254740993`;
  const body = JSON.stringify({
    query_time_ms: 1.5,
    actions: [
      {
        ...transfer,
        global_sequence: "sequence",
        status: "soft_fail",
        act: {
          ...transfer.act,
          data: { amount: "decimal", asset_ids: ["asset"], memo, fee: 1.2e-7 },
        },
      },
      { ...transfer, receipt: { status: "hard_fail" } },
      { ...transfer, executed: true },
      { ...transfer, pending: true },
      transfer,
    ],
    total: 5,
  })
    .replace('"sequence"', "18446744073709551615")
    .replace('"asset"', "9007199254740993")
    .replace('"decimal"', "0.12345678912345678900");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body)));
  const { blob } = await run("json");
  const { actions } = JSON.parse(await blob.text());
  expect(actions[0]).toMatchObject({
    trx_id: transfer.trx_id,
    global_sequence: "18446744073709551615",
    act: {
      data: {
        amount: "0.12345678912345678900",
        asset_ids: ["9007199254740993"],
        memo,
        fee: "1.2e-7",
      },
    },
  });
  expect(actions.map((action) => action.status)).toEqual([
    "soft_fail",
    "hard_fail",
    "executed",
    "pending",
    "unknown",
  ]);
});

test("CSV escapes formulas in every column, quotes, commas and line breaks and prefers the exact quantity", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      page({
        actions: [
          {
            ...transfer,
            status: "@test",
            global_sequence: "18446744073709551613",
            act: {
              ...transfer.act,
              account: " +bad",
              data: {
                ...transfer.act.data,
                from: "-bad",
                to: "\tbad",
                memo: ' =SUM(1,2)\r\n"quoted"',
              },
            },
          },
        ],
      }),
    ),
  );
  const result = await run("csv");
  expect(result.filename).toBe("alice_transactions_unverified.csv");
  const csv = await result.blob.text();
  expect(csv).toContain(
    `"${transfer.trx_id}","","18446744073709551613","","'@test","' +bad"`,
  );
  expect(csv).toContain(
    `"'-bad","'\tbad","9007199254.74099100","WAX","' =SUM(1,2)\r\n""quoted"""`,
  );
});

test("overlapping pages drop only repeated identities, keeping equal actions with distinct or missing ordinals", async () => {
  const actions = Array.from({ length: 500 }, (_, i) => ({
    ...transfer,
    global_sequence: 1000 - i,
  }));
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(page({ actions }))
    .mockResolvedValueOnce(
      page({
        actions: [
          { ...transfer, global_sequence: "501" },
          ...[1, 1, 2, undefined, undefined].map((action_ordinal) => ({
            ...transfer,
            action_ordinal,
          })),
        ],
        total: 506,
      }),
    );
  vi.stubGlobal("fetch", fetch);
  const result = await run("json");
  expect(result).toMatchObject({
    complete: false,
    scanned: 506,
    matched: 504,
  });
  const file = JSON.parse(await result.blob.text());
  expect(file.complete).toBe(false);
  expect(file.actions.slice(-4).map((action) => action.action_ordinal)).toEqual(
    [1, 2, undefined, undefined],
  );
});

test("pages past 10,000 using exact sequence bounds and shrinking totals", async () => {
  vi.useFakeTimers();
  const highest = 18446744073709551615n;
  const fetch = vi.fn(async (url: string) => {
    const params = new URL(url).searchParams;
    const upper = params.get("global_sequence");
    const start = upper ? BigInt(upper.slice(2)) : highest;
    const remaining = 10003 - Number(highest - start);
    return page({
      actions: Array.from({ length: Math.min(500, remaining) }, (_, i) => ({
        ...transfer,
        global_sequence: String(start - BigInt(i)),
      })),
      total: remaining > 10000 ? { value: 10000, relation: "gte" } : remaining,
    });
  });
  vi.stubGlobal("fetch", fetch);
  const pending = run("json");
  await vi.runAllTimersAsync();
  const result = await pending;
  expect(result).toMatchObject({
    matched: 10003,
    scanned: 10003,
    complete: true,
    transactions: 1,
  });
  expect(fetch).toHaveBeenCalledTimes(21);
  expect(new URL(fetch.mock.calls[20][0]).searchParams.get("skip")).toBe("0");
  expect(result.preview).toHaveLength(20);
  const actions = JSON.parse(await result.blob.text()).actions;
  expect(actions).toHaveLength(10003);
  expect(actions[10002].global_sequence).toBe(String(highest - 10002n));
});

test("start-only exports leave the newest window open even when the local clock lags", async () => {
  const after = new Date(Date.now() + 120000).toISOString();
  const fetch = vi.fn().mockResolvedValue(page({ actions: [], total: 0 }));
  vi.stubGlobal("fetch", fetch);
  await run("json", { after });
  const params = new URL(fetch.mock.calls[0][0]).searchParams;
  expect(params.get("after")).toBe(after);
  expect(params.has("before")).toBe(false);
});

test("long ranges cover every millisecond once, newest first, with independent cursors and totals", async () => {
  const request = {
    filter: "eosio.token:transfer",
    after: "2024-01-01T00:00:00.000Z",
    before: "2024-07-01T00:00:00.000Z",
  };
  const fetch = vi.fn(async (url: string) => {
    const params = new URL(url).searchParams;
    return page({
      actions: [{ ...transfer, timestamp: params.get("before") }],
      total: 1,
    });
  });
  vi.stubGlobal("fetch", fetch);
  const result = await run("json", request);
  expect(result).toMatchObject({ scanned: 3, matched: 3, complete: true });
  let end = Date.parse(request.before);
  for (const [url] of fetch.mock.calls) {
    const params = new URL(url).searchParams;
    expect(params.get("filter")).toBe(request.filter);
    expect(params.has("global_sequence")).toBe(false);
    const start = Date.parse(params.get("after"));
    expect(Date.parse(params.get("before"))).toBe(end);
    expect(end - start + 1).toBeLessThanOrEqual(89 * 86400000);
    end = start - 1;
  }
  expect(end + 1).toBe(Date.parse(request.after));
});

test("a repeated cursor is incomplete and cannot loop indefinitely", async () => {
  const actions = Array.from({ length: 500 }, (_, i) => ({
    ...transfer,
    global_sequence: 2000 - i,
  }));
  const fetch = vi.fn(async () => page({ actions }));
  vi.stubGlobal("fetch", fetch);
  expect(await run("csv")).toMatchObject({
    matched: 500,
    complete: false,
    warning: "inconsistent",
  });
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("a rate limit on a later page keeps previously collected rows in an incomplete file", async () => {
  const action = { ...transfer, global_sequence: 42 };
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(page({ actions: [action], total: 2 }))
      .mockResolvedValueOnce(new Response(null, { status: 429 })),
  );
  const result = await run("json");
  expect(result.warning).toBe("interrupted");
  expect(result.filename).toBe("alice_transactions_incomplete.json");
  expect(JSON.parse(await result.blob.text())).toMatchObject({
    complete: false,
    actions: [action],
  });
});

test("bounded sparse scans keep a valid partial file", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn(async () => page({ actions: [], total: 0 }));
  fetch.mockResolvedValueOnce(page({ actions: [transfer], total: 1 }));
  vi.stubGlobal("fetch", fetch);
  const pending = run("json", {
    after: "1900-01-01T00:00:00Z",
    before: "2025-01-01T00:00:00Z",
  });
  await vi.runAllTimersAsync();
  const result = await pending;
  expect(result.warning).toBe("limit");
  expect(fetch).toHaveBeenCalledTimes(200);
  expect(JSON.parse(await result.blob.text())).toMatchObject({
    complete: false,
    actions: [{ trx_id: transfer.trx_id }],
  });
});

test("bookkeeping signs only outgoing token amounts and retains identifiers, status and CSV protection", async () => {
  const rows = [
    transfer.act.data,
    { from: "bob", to: "alice", quantity: "0.00000001 WAX", memo: "=1+1" },
    { from: "alice", to: "alice", amount: "23.400", symbol: "3,ABC" },
    { from: "alice", to: "bob", asset_ids: ["123"] },
    { from: "bob", to: "carol", quantity: "1.00 ABC" },
    { from: "alice", to: "bob", quantity: "1+2 WAX" },
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      page({
        actions: rows.map((data, i) => ({
          ...transfer,
          global_sequence: 100 - i,
          executed: true,
          act: { ...transfer.act, data },
        })),
        total: rows.length,
      }),
    ),
  );
  const result = await run("bookkeeping");
  expect(result.preview.map((row) => row.amount)).toEqual([
    "-9007199254.74099100",
    "0.00000001",
    "23.400",
  ]);
  const csv = await result.blob.text();
  expect(csv).toContain(
    `"WAX","eosio.token","-9007199254.74099100","hello","${transfer.trx_id}","executed","100"`,
  );
  expect(csv).toContain(`"0.00000001","'=1+1"`);
  expect(csv).toContain('"ABC","eosio.token","23.400"');
});

test("a provider page-size cap does not cut off the rest of the requested range", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      page({
        actions: [{ ...transfer, receipts: [{ global_sequence: 19 }] }],
        total: 2,
      }),
    )
    .mockResolvedValueOnce(
      page({ actions: [{ ...transfer, global_sequence: 10 }], total: 1 }),
    );
  vi.stubGlobal("fetch", fetch);
  const result = await run("csv");
  expect(
    new URL(fetch.mock.calls[1][0]).searchParams.get("global_sequence"),
  ).toBe("0-18");
  expect(result).toMatchObject({ matched: 2, complete: true });
  expect(await result.blob.text()).toContain(',"19","","unknown"');
});

test("the byte safeguard counts UTF-8 and only includes whole rows", async () => {
  const memo = "é".repeat(64 * 1024);
  const response: HyperionActionsResponse = {
    actions: Array.from({ length: 300 }, (_, i) => ({
      ...transfer,
      global_sequence: 500 - i,
      act: { ...transfer.act, data: { ...transfer.act.data, memo } },
    })),
    total: 300,
  };
  vi.spyOn(BlockchainApiManager, "getV2Actions").mockResolvedValue(response);
  const result = await run("wax");
  expect(result).toMatchObject({
    matched: 255,
    complete: false,
    warning: "limit",
  });
  expect(result.blob.size).toBeLessThan(32 * 1024 * 1024);
  expect(await result.blob.slice(-3).text()).toBe('"\r\n');
});
