import { afterAll, beforeAll, beforeEach, describe, it, vi } from "vitest";
import assert from "node:assert/strict";
import http from "node:http";
import { close, listen } from "./http.js";
import request from "supertest";
import app from "../src/app.js";
import config from "../src/config/config.js";
import { resetPools } from "../src/services/roundRobin.js";

const getCacheData = vi.hoisted(() => vi.fn());
vi.mock("node-global-storage", () => ({ default: { get: getCacheData } }));

describe("token holder routes", () => {
  const originalLightApi = config.endpoints.lightapi;
  const hits: [string | undefined, string | undefined][] = [];
  let redirect: boolean;
  const upstream = http.createServer((req, res) => {
    hits.push([req.method, req.url]);
    if (redirect && req.url !== "/other-resource") {
      res.writeHead(302, { Location: "/other-resource" });
      res.end();
      return;
    }
    res.setHeader("Content-Type", "application/json");
    res.end(req.url?.startsWith("/api/holdercount/") ? "42" : "[]");
  });

  beforeAll(async () => {
    config.endpoints.lightapi = await listen(upstream);
  });

  afterAll(async () => {
    config.endpoints.lightapi = originalLightApi;
    resetPools();
    await close(upstream);
  });

  beforeEach(() => {
    hits.length = 0;
    redirect = false;
    getCacheData.mockReset();
  });

  const invalidKeys = [
    "",
    "WAX-wax",
    "WAX--eosio.token",
    "WAX-wax-eosio.token-extra",
    "wax-wax-eosio.token",
    "TOOLONGG-wax-eosio.token",
    "WAX-wax-..",
    "WAX-wax-abcdefghijklk",
    "WAX-wax-eosio%2Ftoken",
    "WAX-wax-eosio%252Ftoken",
    "WAX-wax-eosio%5Ctoken",
    "WAX-wax-eosio%3Ftoken",
    "WAX-wax-eosio%23token",
    "WAX-wax-eosio.token%0A",
  ];

  it("serves ordinary token lookups from the cache", async () => {
    const token = { key: "WAX-wax-eosio.token" };
    getCacheData.mockReturnValue({ tokens: [token] });
    await request(app).get(`/api/v1/tokens/${token.key}`).expect(200, token);
    await request(app)
      .get("/api/v1/tokens/UNKNOWN-wax-eosio.token")
      .expect(200, "");
    assert.deepEqual(hits, []);
  });

  for (const { route, path, success, failure } of [
    {
      route: "topHolders",
      path: "/api/topholders",
      success: "[]",
      failure: "[]",
    },
    {
      route: "holdersCount",
      path: "/api/holdercount",
      success: "42",
      failure: "0",
    },
  ]) {
    const base = `/api/v1/tokens/${route}`;
    const suffix = route === "topHolders" ? "/500" : "";

    it(`${route} rejects malformed keys before contacting the upstream`, async () => {
      for (const key of invalidKeys) {
        const url = key ? `${base}/${key}` : base;
        await request(app)
          .get(url)
          .expect(400, { message: "Invalid token key" });
      }
      assert.deepEqual(hits, []);
    });

    it(`${route} only requests the configured Light API path for valid keys`, async () => {
      await request(app)
        .get(`${base}/WAX-wax-eosio.token`)
        .expect(200, success);
      await request(app)
        .get(`${base}/ABCDEFG-waxtest-abcdefghijklj`)
        .expect(200, success);
      assert.deepEqual(hits, [
        ["GET", `${path}/${config.network}/eosio.token/WAX${suffix}`],
        ["GET", `${path}/${config.network}/abcdefghijklj/ABCDEFG${suffix}`],
      ]);
    });

    it(`${route} does not follow upstream redirects`, async () => {
      redirect = true;
      await request(app)
        .get(`${base}/WAX-wax-eosio.token`)
        .expect(500, failure);
      assert.deepEqual(hits, [
        ["GET", `${path}/${config.network}/eosio.token/WAX${suffix}`],
      ]);
    });
  }
});
