import http from "node:http";
import { createRequire } from "node:module";

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type ApiApp from "../src/app.js";
import type ApiConfig from "../src/config/config.js";
import { close, closedServerUrl, listen } from "./http.js";

const getCacheData = vi.hoisted(() => vi.fn());
const rootPackage = createRequire(import.meta.url)("../../../package.json");
vi.mock("../src/state.js", () => ({
  state: {
    get cacheData() {
      return getCacheData();
    },
  },
}));

describe("GET /api/v1/health", function () {
  let rpcUrl: string;
  let unavailableUrl: string;
  let headTime: string;
  let config: typeof ApiConfig;
  let app: typeof ApiApp;

  const rpc = http.createServer((req, res) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ head_block_num: 123, head_block_time: headTime }));
  });

  beforeAll(async () => {
    rpcUrl = await listen(rpc);
    unavailableUrl = await closedServerUrl();
  });
  afterAll(() => close(rpc));

  beforeEach(async () => {
    // The health route caches the upstream probe, so start each case with a fresh app.
    vi.resetModules();
    ({ default: config } = await import("../src/config/config.js"));
    ({ default: app } = await import("../src/app.js"));
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    const { state } = await import("../src/state.js");
    delete state.realtime;
    await app.close();
  });

  const populated = () =>
    getCacheData.mockReturnValue({
      producers: [{ owner: "a" }],
      tokens: [{ key: "t" }],
    });

  it("shares a probe and falls back when the primary hangs, without leaking provider details", async () => {
    config.endpoints.default =
      "https://primary.invalid/private;https://backup.invalid";
    populated();
    await app.ready();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const calls = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce(
        (_, options) =>
          new Promise<Response>((_, reject) => {
            options!.signal!.addEventListener("abort", () =>
              reject(options!.signal!.reason),
            );
          }),
      )
      .mockResolvedValueOnce(
        Response.json({
          head_block_num: 456,
          head_block_time: new Date().toISOString().slice(0, -1),
        }),
      );
    const requests = Promise.all([
      app.inject("/api/v1/health"),
      app.inject("/api/v1/health/details"),
    ]);
    await vi.advanceTimersByTimeAsync(2500);
    const responses = await requests;
    expect(calls).toHaveBeenCalledTimes(2);
    expect(calls.mock.calls[1][0]).toBe(
      "https://backup.invalid/v1/chain/get_info",
    );
    for (const response of responses) {
      expect(response.statusCode).toBe(200);
      expect(response.body).not.toContain(".invalid");
      expect(response.json().degraded).toEqual([]);
    }
    expect(responses[0].json()).not.toHaveProperty("diagnostics");
    const { diagnostics, ...summary } = responses[1].json();
    expect(summary).toEqual(responses[0].json());
    expect(diagnostics.upstreams.default).toMatchObject({
      configured: 2,
      cooling_down: 1,
      last_failure_at: expect.any(Number),
      last_success_at: expect.any(Number),
    });
  });

  it("flags history only when the entire pool has failed and clears it on recovery", async () => {
    const { getPool } = await import("../src/services/roundRobin.js");
    config.endpoints.default = rpcUrl;
    config.endpoints.history = "https://one.invalid;https://two.invalid";
    headTime = new Date().toISOString().slice(0, -1);
    populated();
    const pool = getPool(config.endpoints.history);
    const flags = async () =>
      (await app.inject("/api/v1/health")).json().degraded;
    pool.markFailed(pool.endpoints[0]);
    expect(await flags()).toEqual([]);
    pool.markFailed(pool.endpoints[1]);
    expect(await flags()).toEqual(["history_unavailable"]);
    pool.recordSuccess(5);
    expect(await flags()).toEqual([]);
  });

  it("reports freshness and block progress independently of readiness and the cached probe", async () => {
    const { state } = await import("../src/state.js");
    config.network_type = "mainnet";
    config.endpoints.default = rpcUrl;
    const now = Date.now();
    headTime = new Date(now).toISOString().slice(0, -1);
    getCacheData.mockReturnValue({
      producers: [{}],
      tokens: [{}],
      proxies: [],
      tokensUpdatedAt: now - 600_000,
      statistics: {
        market_data: {},
        atomicassets: { transfers_24h: 0, transfers_24h_updated_at: now },
      },
    });
    const health = async () =>
      (await app.inject("/api/v1/health/details")).json();
    const body = await health();
    expect(body.status).toBe("ok");
    expect(body.degraded).toEqual(["tokens_stale"]);
    expect(body.diagnostics.caches).toMatchObject({
      producers: { status: "unknown", age_seconds: null },
      tokens: { status: "stale", stale_after_seconds: 600 },
      atomic_transfers: { status: "fresh" },
      proxies: { status: "empty" },
    });
    expect(body.diagnostics.realtime.status).toBe("idle");
    state.realtime = { startedAt: now };
    expect((await health()).diagnostics.realtime.status).toBe("starting");
    state.realtime.startedAt = now - 16_000;
    expect((await health()).diagnostics.realtime.status).toBe("stalled");
    expect((await app.inject("/api/v1/health")).json().degraded).toEqual([
      "tokens_stale",
      "realtime_stalled",
    ]);
    state.realtime.lastBlockAt = Date.now();
    expect((await health()).diagnostics.realtime.status).toBe("active");
  });

  it("returns 200 when the chain answers with a recent head block and caches are populated", async function () {
    config.endpoints.default = rpcUrl;
    headTime = new Date().toISOString().slice(0, -1);
    populated();
    const res = await app.inject("/api/v1/health");
    const body = res.json();
    expect(res.statusCode).to.equal(200);
    expect(body.status).to.equal("ok");
    expect(body.version).to.equal(rootPackage.version);
    expect(body).to.have.property("commit");
    expect(body.chain.head_block_num).to.equal(123);
  });

  it("returns 503 when the head block is stale", async function () {
    config.endpoints.default = rpcUrl;
    headTime = new Date(Date.now() - 10 * 60 * 1000).toISOString().slice(0, -1);
    populated();
    const res = await app.inject("/api/v1/health");
    const body = res.json();
    expect(res.statusCode).to.equal(503);
    expect(body.chain.ok).to.equal(false);
    const details = await app.inject("/api/v1/health/details");
    expect(details.statusCode).toBe(503);
    expect(details.json()).toMatchObject(body);
  });

  it("returns 200 when one provider in a list is down and the next one answers", async function () {
    config.endpoints.default = `${unavailableUrl},${rpcUrl}`;
    headTime = new Date().toISOString().slice(0, -1);
    populated();
    const res = await app.inject("/api/v1/health");
    const body = res.json();
    expect(res.statusCode).to.equal(200);
    expect(body.chain.ok).to.equal(true);
  });

  it("returns 503 when the chain RPC is unreachable", async function () {
    config.endpoints.default = unavailableUrl;
    populated();
    const res = await app.inject("/api/v1/health");
    const body = res.json();
    expect(res.statusCode).to.equal(503);
    expect(body.chain.error).to.match(/unreachable|timeout/);
  });

  it("returns 503 when the caches are still empty", async function () {
    config.endpoints.default = rpcUrl;
    headTime = new Date().toISOString().slice(0, -1);
    getCacheData.mockReturnValue({ producers: [], tokens: [] });
    const res = await app.inject("/api/v1/health");
    const body = res.json();
    expect(res.statusCode).to.equal(503);
    expect(body.caches).to.deep.equal({ producers: false, tokens: false });
  });
  it("returns 503 on mainnet when the tokens cache is empty", async function () {
    config.network_type = "mainnet";
    config.endpoints.default = rpcUrl;
    headTime = new Date().toISOString().slice(0, -1);
    getCacheData.mockReturnValue({ producers: [{ owner: "a" }], tokens: [] });
    const res = await app.inject("/api/v1/health");
    const body = res.json();
    expect(res.statusCode).to.equal(503);
    expect(body.caches.tokens).to.equal(false);
  });

  // The tokens cron runs on mainnet only, so the tokens cache is always empty on testnet.
  it("returns 200 on testnet with an empty tokens cache", async function () {
    config.network_type = "testnet";
    config.endpoints.default = rpcUrl;
    headTime = new Date().toISOString().slice(0, -1);
    getCacheData.mockReturnValue({ producers: [{ owner: "a" }], tokens: [] });
    const res = await app.inject("/api/v1/health");
    const body = res.json();
    expect(res.statusCode).to.equal(200);
    expect(body.network).to.equal("testnet");
    expect(body.degraded).toEqual([]);
    expect(
      (await app.inject("/api/v1/health/details")).json().diagnostics.caches
        .tokens,
    ).toBeNull();
    expect(body.caches.tokens).to.equal(true);
  });

  it("returns 503 on testnet when the producers cache is empty", async function () {
    config.network_type = "testnet";
    config.endpoints.default = rpcUrl;
    headTime = new Date().toISOString().slice(0, -1);
    getCacheData.mockReturnValue({ producers: [], tokens: [] });
    const res = await app.inject("/api/v1/health");
    const body = res.json();
    expect(res.statusCode).to.equal(503);
    expect(body.caches.producers).to.equal(false);
  });
});
