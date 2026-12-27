// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import config from "../config";
import type { HyperionTransactionResponse } from "../types/blockchain";
import {
  resolveNetworkEndpoints,
  saveIndex,
} from "../utilities/network-endpoints";
import { getTransaction } from "./transactionLookup";

const id = "abc123ef".repeat(8);
const different = "f".repeat(64);
const path = `/v2/history/get_transaction?id=${id}`;
const first = "https://first.example";
const selected = "https://selected.example";
const rpc = "https://rpc.example";
const action = {
  trx_id: id,
  block_num: 45,
  act: { account: "eosio", name: "noop" },
};
const result = {
  trx_id: id,
  executed: true,
  actions: [action],
} satisfies HyperionTransactionResponse;
const fetchMock = vi.fn<typeof fetch>();
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status });

beforeEach(() => {
  vi.stubEnv("VITE_HISTORY_ENDPOINTS", `${first},${selected},${selected}/`);
  vi.stubEnv("VITE_RPC_ENDPOINTS", rpc);
  saveIndex("historyv2", 1);
  vi.stubGlobal("fetch", fetchMock.mockReset());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  localStorage.clear();
});

test.each([
  ["empty index", { executed: false, actions: [] }],
  ["no actions field", { executed: false, trx_id: id }],
  ["pending", { pending: true, trx_id: id }],
  ["different transaction", { ...result, trx_id: different }],
  [
    "mixed traces",
    { ...result, actions: [action, { ...action, trx_id: different }] },
  ],
  ["unidentified actions", { actions: [{ act: action.act }] }],
  ["malformed action", { ...result, actions: [{}] }],
  ["invalid block", { ...result, actions: [{ ...action, block_num: true }] }],
  [
    "conflicting blocks",
    { ...result, actions: [action, { ...action, block_num: 46 }] },
  ],
  [
    "invalid ordinal",
    { ...result, actions: [{ ...action, action_ordinal: "Infinity" }] },
  ],
  ["malformed response", null],
] as const)(
  "falls back from %s without replacing the selected provider",
  async (_, body) => {
    fetchMock
      .mockResolvedValueOnce(json(body))
      .mockResolvedValueOnce(json(result));
    const transaction = await getTransaction(id.toUpperCase());
    expect(transaction.id).toBe(id.toUpperCase());
    expect(transaction.block_num).toBe(45);
    expect(transaction.trx.receipt.status).toBe("executed");
    expect(transaction.raw).toEqual(result);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${selected}${path}`,
      `${first}${path}`,
    ]);
    expect(resolveNetworkEndpoints().historyV2Endpoint).toBe(selected);
  },
);

test("times out a stalled read before trying the next provider", async () => {
  vi.useFakeTimers();
  fetchMock
    .mockImplementationOnce(
      (_, init) =>
        new Promise((_, reject) => {
          init.signal.addEventListener("abort", () =>
            reject(init.signal.reason),
          );
        }),
    )
    .mockResolvedValueOnce(json(result));
  const lookup = getTransaction(id);
  await vi.advanceTimersByTimeAsync(3000);
  await expect(lookup).resolves.toMatchObject({ id });
  expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("cancellation stops provider fallback and the optional chain check", async () => {
  const controller = new AbortController();
  fetchMock.mockImplementationOnce(async () => {
    controller.abort();
    return json({ executed: false, actions: [] });
  });
  await expect(getTransaction(id, controller.signal)).rejects.toBe(
    controller.signal.reason,
  );
  expect(fetchMock).toHaveBeenCalledOnce();
});

test.each([
  [404, {}, "unavailable"],
  [404, { status: "error", message: "Transaction not found" }, "missing"],
  [503, {}, "unavailable"],
  [200, { executed: false, actions: [], error: "failed" }, "unavailable"],
  [200, { status: "pending", actions: [] }, "pending"],
] as const)(
  "classifies mixed history results with HTTP %i and %j as %s",
  async (status, data, reason) => {
    fetchMock
      .mockResolvedValueOnce(json(data, status))
      .mockResolvedValueOnce(json({ executed: false, actions: [] }))
      .mockResolvedValueOnce(json({}, 404));
    await expect(getTransaction(id)).rejects.toMatchObject({ reason });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2]).toMatchObject([
      `${rpc}/v1/chain/get_transaction_status`,
      { method: "POST", body: JSON.stringify({ id }) },
    ]);
  },
);

test("localnet only consults locally configured providers", async () => {
  const original = { ...config.endpoints };
  const networkType = config.network_type;
  try {
    config.network_type = "localnet";
    config.endpoints.historyV2 = { "http://localhost:7000": 100 };
    config.endpoints.default = "";
    fetchMock.mockResolvedValueOnce(json({ executed: false, actions: [] }));
    await expect(getTransaction(id)).rejects.toMatchObject({
      reason: "missing",
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `http://localhost:7000${path}`,
    ]);
  } finally {
    config.network_type = networkType;
    Object.assign(config.endpoints, original);
  }
});
