import assert from "node:assert/strict";
import http from "node:http";

import { afterAll, beforeAll, beforeEach, describe, it, vi } from "vitest";

import app from "../src/app.js";
import config from "../src/config/config.js";
import tokenHelper from "../src/helpers/token.js";
import blockchain from "../src/services/blockchainApiManager.js";
import FetchManager from "../src/services/fetchManager.js";
import { resetPools } from "../src/services/roundRobin.js";
import { close, listen } from "./http.js";

const getCacheData = vi.hoisted(() => vi.fn());
vi.mock("../src/state.js", () => ({
  state: {
    get cacheData() {
      return getCacheData();
    },
  },
}));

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
    await Promise.all([app.close(), close(upstream)]);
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
    const found = await app.inject(`/API/V1/TOKENS/${token.key}/`);
    assert.equal(found.statusCode, 200);
    assert.deepEqual(found.json(), token);

    const missing = await app.inject("/api/v1/tokens/UNKNOWN-wax-eosio.token");
    assert.equal(missing.statusCode, 200);
    assert.equal(missing.body, "");
    assert.deepEqual(hits, []);
  });

  it("does not count WAX twice or fail on missing market data", async () => {
    getCacheData.mockReturnValue({
      statistics: { market_data: { market_cap: { usd: 100 } } },
      tokens: [
        { key: "WAX-wax-eosio.token", marketdata: { marketcap_usd: 95 } },
        { key: "TEST-wax-test.token", marketdata: { marketcap_usd: 20 } },
        { marketdata: null },
      ],
    });
    const res = await app.inject("/api/v1/tokens/stats");
    assert.deepEqual(res.json(), {
      token_price_usd: 0,
      market_cap_usd: 100,
      tokens_market_cap_usd: 20,
      token_tokens_market_cap_usd: 120,
    });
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
        const res = await app.inject(url);
        assert.equal(res.statusCode, 400);
        assert.deepEqual(res.json(), { message: "Invalid token key" });
      }
      assert.deepEqual(hits, []);
    });

    it(`${route} only requests the configured Light API path for valid keys`, async () => {
      for (const key of [
        "WAX-wax-eosio.token",
        "ABCDEFG-waxtest-abcdefghijklj",
      ]) {
        const res = await app.inject(`${base}/${key}`);
        assert.equal(res.statusCode, 200);
        assert.match(String(res.headers["content-type"]), /^application\/json/);
        assert.equal(res.body, success);
      }
      assert.deepEqual(hits, [
        ["GET", `${path}/${config.network}/eosio.token/WAX${suffix}`],
        ["GET", `${path}/${config.network}/abcdefghijklj/ABCDEFG${suffix}`],
      ]);
    });

    it(`${route} does not follow upstream redirects`, async () => {
      redirect = true;
      const res = await app.inject(`${base}/WAX-wax-eosio.token`);
      assert.equal(res.statusCode, 500);
      assert.match(String(res.headers["content-type"]), /^application\/json/);
      assert.equal(res.body, failure);
      assert.deepEqual(hits, [
        ["GET", `${path}/${config.network}/eosio.token/WAX${suffix}`],
      ]);
    });
  }
});

describe("token market refresh", () => {
  const market = {
    chain: "wax",
    base_token: { str: "WAX@eosio.token" },
    quote_token: {
      contract: "test.token",
      symbol: { name: "TEST", precision: 4 },
    },
    last_price: 0.125,
    change24: 0,
    volume24: 8000,
    target_volume: 8000,
    base_volume: 65000,
  };
  const metadata = [
    {
      chain: "wax",
      account: "eosio.token",
      symbol: "WAX",
      name: "WAX",
      logo: "wax.png",
    },
    {
      chain: "wax",
      account: "other.token",
      symbol: "WAX",
      name: "Other",
      logo: "other.png",
    },
  ];

  it.each([0.004, null])(
    "uses token units and WAX turnover with a %s USD quote",
    async (waxUsd) => {
      const fetch = vi
        .spyOn(FetchManager, "get")
        .mockResolvedValueOnce(
          waxUsd
            ? {
                market_data: {
                  current_price: { usd: waxUsd },
                  market_cap: { usd: 10 },
                },
              }
            : null,
        )
        .mockResolvedValueOnce([market])
        .mockResolvedValueOnce(metadata);
      const chain = vi
        .spyOn(blockchain, "getTableRows")
        .mockResolvedValueOnce({
          rows: [
            { supply: "100000.0000 TEST", max_supply: "200000.0000 TEST" },
          ],
        })
        .mockResolvedValue({ rows: [] });
      try {
        const tokens = await tokenHelper.generateTokensRank();
        const token = tokens.find((entry) => entry.symbol === "TEST")!;
        assert.deepEqual(token.marketdata, {
          price: 0.125,
          price_usd: waxUsd ? 0.0005 : null,
          marketcap_usd: waxUsd ? 50 : null,
          change_24hr: 0,
          volume_24hr: 65000,
          volume_24hr_usd: waxUsd ? 32 : null,
        });
        assert.deepEqual(token.pairs[0].quote, {
          price: 0.125,
          price_usd: waxUsd ? 0.0005 : null,
          volume_base_24hr: 65000,
          volume_quote_24hr: 8000,
          volume_base_24hr_usd: waxUsd ? 32 : null,
        });
        if (waxUsd) assert.equal(token.rank, 1);
        const other = tokens.find((entry) => entry.account === "other.token")!;
        assert.equal(other.marketdata.price_usd, null);
        assert.equal(other.supply.circulating, null);
      } finally {
        fetch.mockRestore();
        chain.mockRestore();
      }
    },
  );
});
