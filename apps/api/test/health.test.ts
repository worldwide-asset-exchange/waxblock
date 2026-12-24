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

  afterEach(() => app.close());

  const populated = () =>
    getCacheData.mockReturnValue({
      producers: [{ owner: "a" }],
      tokens: [{ key: "t" }],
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
