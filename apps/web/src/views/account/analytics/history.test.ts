import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { checkEndpointHealth } from "../../../app/services/endpointHealth";
import type { HyperionAction } from "../../../app/types/blockchain";
import {
  loadBatch,
  utcRange,
  nextBatch,
  summarize,
  type AnalyticsRange,
} from "./history";

const endpoint = "https://history.example";
vi.mock("../../../app/services/endpointHealth", () => ({
  checkEndpointHealth: vi.fn(async () => ({
    ping: 1,
    coverage: "full",
    dataUntil: Date.now(),
  })),
}));

async function loadAnalytics(
  account: string,
  range: AnalyticsRange,
  signal: AbortSignal,
) {
  return summarize(account, [
    await loadBatch(account, range, signal, endpoint),
  ]);
}

const timestamp = "2026-03-29T11:00:00";
const now = "2026-03-29T12:00:00.000Z";
const transfer = (
  sequence: number,
  data: Record<string, unknown> = {},
): HyperionAction => ({
  trx_id: "first",
  timestamp,
  global_sequence: sequence,
  act: {
    account: "eosio.token",
    name: "transfer",
    data: { from: "bob", to: "alice", quantity: "1.00000001 WAX", ...data },
  },
});

const fetchPage = vi.fn<typeof fetch>();
const controller = new AbortController();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(now));
  vi.stubGlobal("localStorage", { getItem: () => "0" });
  fetchPage.mockReset();
  vi.stubGlobal("fetch", (url: string, options: RequestInit) => {
    const params = new URL(url).searchParams;
    return params.has("account")
      ? fetchPage(url, options)
      : Promise.resolve(
          Response.json({ actions: [{ timestamp: params.get("after") }] }),
        );
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("counts distinct executions, unique transactions and exact system token flows", async () => {
  const actions: HyperionAction[] = [
    {
      ...transfer(1),
      receipts: [
        { receiver: "eosio.token", global_sequence: 1 },
        { receiver: "alice", global_sequence: 2 },
        { receiver: "eosio.token", global_sequence: 3 },
        { receiver: "alice", global_sequence: 4 },
      ],
    },
    { ...transfer(2), receiver: "alice" },
    { ...transfer(4), receipts: [{ receiver: "bob" }] },
    transfer(5, {
      from: "alice",
      to: "carol",
      quantity: "90071992.54740993 WAX",
    }),
    transfer(6, { from: "alice" }),
    transfer(7, { to: "carol" }),
    transfer(8, { quantity: "5.00000000 OTHER" }),
    { ...transfer(9), act: { ...transfer(9).act, account: "other.token" } },
    { ...transfer(10), status: "soft_fail" },
    { ...transfer(11), executed: false },
    {
      ...transfer(12, { quantity: undefined, amount: 1e-8, symbol: "WAX" }),
      trx_id: "second",
      timestamp: undefined,
      "@timestamp": "2026-03-28T12:00:00Z",
    },
  ];
  fetchPage.mockResolvedValueOnce(Response.json({ actions }));
  const result = await loadAnalytics("alice", 1, controller.signal);
  expect(result).toMatchObject({
    coverage: "complete",
    incomplete: false,
    transactions: 2,
    actions: 8,
    incoming: 200000003n,
    outgoing: 9007199254740993n,
    net: -9007199054740990n,
    contracts: [
      ["eosio.token", 7],
      ["other.token", 1],
    ],
    counterparties: [
      {
        name: "bob",
        transfers: 3,
        incoming: 200000003n,
        outgoing: 0n,
        net: 200000003n,
      },
      {
        name: "carol",
        transfers: 1,
        incoming: 0n,
        outgoing: 9007199254740993n,
        net: -9007199254740993n,
      },
    ],
  });
  expect(result.buckets[0]).toMatchObject({
    actions: 1,
    incoming: 1n,
    outgoing: 0n,
    net: 1n,
  });
  expect(result.buckets[23]).toMatchObject({
    actions: 7,
    incoming: 200000002n,
    outgoing: 9007199254740993n,
    net: -9007199054740991n,
  });
  expect(result.buckets.map((bucket) => bucket.transactions)).toEqual([
    1,
    ...Array(22).fill(0),
    1,
  ]);
});

test("uses a fixed UTC range and raw offsets across capped pages and overlapping rows", async () => {
  const first = {
    ...transfer(1),
    global_sequence: undefined,
    action_ordinal: 1,
  };
  const second = { ...first, action_ordinal: 2 };
  fetchPage
    .mockResolvedValueOnce(
      Response.json({ actions: [first, second], total: { value: 4 } }),
    )
    .mockResolvedValueOnce(
      Response.json({ actions: [second, transfer(3)], total: 4 }),
    );
  const result = await loadAnalytics("alice", 7, controller.signal);
  expect(result).toMatchObject({
    scanned: 4,
    incomplete: true,
    transactions: 1,
    actions: 3,
    incoming: 300000003n,
  });
  expect(fetchPage).toHaveBeenCalledTimes(2);
  for (const [index, [url]] of fetchPage.mock.calls.entries()) {
    const request = new URL(String(url));
    expect(request.origin).toBe(endpoint);
    expect(request.pathname).toBe("/v2/history/get_actions");
    expect(Object.fromEntries(request.searchParams)).toEqual({
      account: "alice",
      after: "2026-03-22T12:00:00.000Z",
      before: now,
      limit: "100",
      sort: "desc",
      skip: String(index * 2),
      track: "true",
    });
  }
});

test("continues beyond a short lower-bound page and retains every transfer partner", async () => {
  const names = ["frank", "erin", "dan", "carol", "bob", "zoe"];
  fetchPage
    .mockResolvedValueOnce(
      Response.json({
        actions: names.map((from, index) => transfer(index + 1, { from })),
        total: { value: 6, relation: "gte" },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        actions: [transfer(7, { from: "alice", to: "zoe" })],
        total: { value: 7, relation: "eq" },
      }),
    );
  const result = await loadAnalytics("alice", 7, controller.signal);
  expect(result.coverage).toBe("complete");
  expect(result.counterparties).toHaveLength(6);
  expect(result.counterparties.find((row) => row.name === "zoe")).toEqual({
    name: "zoe",
    transfers: 2,
    incoming: 100000001n,
    outgoing: 100000001n,
    net: 0n,
  });
});

test.each([
  [undefined, false],
  ["2026-03-26", false],
  ["2026-03-20", true],
] as const)(
  "an exact zero only verifies history indexed since %s when the range is covered",
  async (since, covered) => {
    const dataSince = since && Date.parse(since);
    vi.mocked(checkEndpointHealth).mockResolvedValueOnce({
      ping: 1,
      coverage: since ? "partial" : "unknown",
      dataSince,
      dataUntil: Date.now(),
    });
    fetchPage.mockResolvedValueOnce(Response.json({ actions: [], total: 0 }));
    const result = await loadAnalytics("alice", 7, controller.signal);
    expect(result.canCompare).toBe(covered);
    expect(result.providerLimited).toBe(!covered);
    expect(result.coveredFrom).toBe(
      covered ? result.start : (dataSince ?? result.end),
    );
  },
);

test("keeps usable rows if pagination breaks but rejects a failed first page", async () => {
  fetchPage
    .mockResolvedValueOnce(Response.json({ actions: [transfer(1)], total: 2 }))
    .mockResolvedValueOnce(Response.json({ error: "history unavailable" }))
    .mockResolvedValueOnce(Response.json({}));
  expect(await loadAnalytics("alice", 7, controller.signal)).toMatchObject({
    coverage: "interrupted",
    incoming: 100000001n,
  });
  await expect(loadAnalytics("alice", 7, controller.signal)).rejects.toThrow(
    "Invalid history response",
  );
});

test("skips invalid timestamps and quantities without rounding extra precision or claiming full coverage", async () => {
  fetchPage.mockResolvedValueOnce(
    Response.json({
      actions: [
        { ...transfer(1), timestamp: "invalid" },
        { ...transfer(2), timestamp: "2026-01-01T00:00:00" },
        transfer(3, { quantity: "1.123456789 WAX" }),
        transfer(4, { quantity: "-1 WAX" }),
        transfer(5, {
          quantity: undefined,
          amount: "0.12345678",
          symbol: "WAX",
        }),
      ],
    }),
  );
  expect(await loadAnalytics("alice", 7, controller.signal)).toMatchObject({
    incomplete: true,
    actions: 3,
    incoming: 12345678n,
    counterparties: [{ name: "bob", transfers: 1 }],
  });
});

test("aborting a scan cancels the in-flight fetch and prevents another page", async () => {
  const abort = new AbortController();
  fetchPage.mockImplementationOnce(async () => {
    abort.abort();
    return Response.json({ actions: [transfer(1)], total: 2 });
  });
  await expect(loadAnalytics("alice", 7, abort.signal)).rejects.toMatchObject({
    name: "AbortError",
  });
  expect(fetchPage).toHaveBeenCalledTimes(1);
  expect(fetchPage.mock.calls[0][1].signal.aborted).toBe(true);
});

test("load more keeps the original bounds, deduplicates across batches and stops at the history window", async () => {
  fetchPage.mockImplementation(async (url) => {
    const skip = Number(new URL(String(url)).searchParams.get("skip"));
    return Response.json({
      actions: Array.from({ length: 100 }, (_, i) =>
        transfer(skip + i === 2500 ? 2499 : skip + i),
      ),
      total: { value: 100, relation: "gte" },
    });
  });
  const first = await loadBatch("alice", 30, controller.signal, endpoint);
  expect(first.scanned).toBe(2500);
  const partial = summarize("alice", [first]);
  expect(partial.buckets).toHaveLength(30);
  expect(partial.coveredFrom).toBe(Date.parse(timestamp + "Z"));
  vi.advanceTimersByTime(90000);
  const pages = [first];
  for (let i = 1; i < 4; i++)
    pages.push(
      await loadBatch("alice", 30, controller.signal, nextBatch(pages[i - 1])),
    );
  expect(nextBatch(pages[3])).toBeUndefined();
  expect(fetchPage).toHaveBeenCalledTimes(100);
  const request = new URL(String(fetchPage.mock.lastCall[0]));
  expect(request.searchParams.get("before")).toBe(now);
  expect(request.searchParams.get("skip")).toBe("9900");
  expect(summarize("alice", pages)).toMatchObject({
    transactions: 1,
    actions: 9999,
    incomplete: true,
    coverage: "limit",
    incoming: 999900009999n,
  });
});

test("custom ranges use inclusive UTC dates with bounded chart size", async () => {
  fetchPage.mockImplementation(async () => Response.json({ actions: [] }));
  const same = await loadAnalytics(
    "alice",
    utcRange("2026-03-28", "2026-03-28"),
    controller.signal,
  );
  expect(new Date(same.start).toISOString()).toBe("2026-03-28T00:00:00.000Z");
  expect(new Date(same.end).toISOString()).toBe("2026-03-28T23:59:59.999Z");
  expect(same.buckets).toHaveLength(24);
  const year = await loadAnalytics(
    "alice",
    utcRange("2025-01-01", "2026-03-29"),
    controller.signal,
  );
  expect(year.end).toBe(Date.parse(now));
  expect(year.buckets.length).toBeLessThanOrEqual(30);
});
