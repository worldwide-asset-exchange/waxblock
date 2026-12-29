import assert from "node:assert/strict";
import http from "node:http";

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

import app from "../src/app.js";
import config from "../src/config/config.js";
import tokenHelper from "../src/helpers/token.js";
import type { AnalyticsToken } from "../src/services/alcor.js";
import blockchain from "../src/services/blockchainApiManager.js";
import FetchManager from "../src/services/fetchManager.js";
import { resetPools } from "../src/services/roundRobin.js";
import { close, listen } from "./http.js";

const { state: initialState } =
  await vi.importActual<typeof import("../src/state.js")>("../src/state.js");
const getCacheData = vi.hoisted(() => vi.fn());
vi.mock("../src/state.js", () => ({
  state: {
    get cacheData() {
      return getCacheData();
    },
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it.each([
  [2.77, 0.002, true],
  [2.77, undefined, false],
  [0.001, 0.002, false],
  [2.77, 0, false],
] as const)(
  "keeps the USD quote and validates the all-time range %s / %s",
  async (high, low, valid) => {
    vi.spyOn(FetchManager, "get").mockResolvedValueOnce({
      market_data: {
        current_price: { usd: 0.003 },
        market_cap: { usd: 100 },
        ath: { usd: high, eur: 2.5 },
        atl: { usd: low },
      },
    });
    const market = await tokenHelper.getMarketData();
    expect(market?.current_price.usd).toBe(0.003);
    expect(market?.ath).toEqual(valid ? { usd: high } : undefined);
    expect(market?.atl).toEqual(valid ? { usd: low } : undefined);
  },
);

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

  it("retains exact balances on Alcor fallback and reuses the bulk count", async () => {
    const key = "TLM-wax-alien.worlds";
    getCacheData.mockReturnValue({ tokens: [{ key, holders_count: 123 }] });
    vi.spyOn(blockchain, "getTokenHoldersCount").mockRejectedValue(
      new Error("Offline"),
    );
    vi.spyOn(blockchain, "getTokenTopHolders").mockResolvedValue({
      error: "Offline",
    });
    const fetch = vi.spyOn(FetchManager, "get").mockResolvedValue({
      chain: "wax",
      tokenId: "tlm-alien.worlds",
      stats: { count: 123 },
      holders: [{ account: "alice", amount: "1234567890.12345678" }],
    });
    assert.equal(
      (await app.inject("/api/v1/tokens/holdersCount/" + key)).json(),
      123,
    );
    expect(fetch).not.toHaveBeenCalled();
    const res = await app.inject("/api/v1/tokens/topHolders/" + key);
    assert.deepEqual(res.json(), [["alice", "1234567890.12345678"]]);
    expect(fetch).toHaveBeenCalledWith(
      "https://api.alcor.exchange/wax/tokens/tlm-alien.worlds/holders?limit=500",
      { timeout: 3000 },
    );
    getCacheData.mockReturnValue({ tokens: [] });
    assert.equal(
      (await app.inject("/api/v1/tokens/holdersCount/" + key)).json(),
      123,
    );
    expect(fetch).toHaveBeenLastCalledWith(
      "https://api.alcor.exchange/wax/tokens/tlm-alien.worlds/holders?limit=1",
      { timeout: 3000 },
    );
  });

  it("never requests mainnet holders for testnet", async () => {
    vi.spyOn(blockchain, "getTokenTopHolders")
      .mockResolvedValueOnce([["alice", 1e-8]])
      .mockRejectedValue(new Error("Offline"));
    const valid = await app.inject(
      "/api/v1/tokens/topHolders/WAX-waxtest-eosio.token",
    );
    assert.deepEqual(valid.json(), [["alice", 1e-8]]);
    const fetch = vi.spyOn(FetchManager, "get");
    const res = await app.inject(
      "/api/v1/tokens/topHolders/WAX-waxtest-eosio.token",
    );
    assert.equal(res.statusCode, 500);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("loads spot pairs and pools by volume then TVL on detail only and caches them through outages", async () => {
    const base = {
      id: "tlm-alien.worlds",
      symbol: "TLM",
      contract: "alien.worlds",
    };
    const quote = {
      id: "usdt-wrap.alcor",
      symbol: "USDT",
      contract: "wrap.alcor",
    };
    const token = {
      symbol: base.symbol,
      account: base.contract,
      key: "TLM-wax-alien.worlds",
      has_markets: true,
    };
    getCacheData.mockReturnValue({ tokens: [token] });
    const pool = {
      token_a: { ...quote, reserve: "1.000000" },
      token_b: { ...base, reserve: "4287701.3093" },
      active: true,
      fee_tier: 3000,
      volume_usd: 100,
    };
    const fetch = vi
      .spyOn(FetchManager, "get")
      .mockResolvedValueOnce({
        token_id: base.id,
        market_list: [
          { base, quote, paused: false, last_price: 0.0007, volume_usd: 1 },
        ],
        pool_list: [
          { ...pool, pool_id: 0, tvl_usd: null, volume_usd: 0 },
          { ...pool, pool_id: 1, tvl_usd: 999, volume_usd: null },
          { ...pool, pool_id: 2, tvl_usd: 4, apr: { total: 8.1565 } },
          { ...pool, pool_id: 3, tvl_usd: 0, apr: { total: 0 } },
          { ...pool, pool_id: 4, tvl_usd: 100, volume_usd: 99 },
        ],
      })
      .mockRejectedValue(new Error("Offline"));
    assert.deepEqual((await app.inject("/api/v1/tokens")).json(), [token]);
    expect(fetch).not.toHaveBeenCalled();
    const get = async () =>
      (await app.inject("/api/v1/tokens/" + token.key)).json();
    const details = await get();
    assert.equal(details.pairs[0].id, "tlm-alien.worlds_usdt-wrap.alcor");
    assert.equal(details.pairs[0].quote.price, 0.0007);
    assert.deepEqual(
      details.pools.map((row: { id: number }) => row.id),
      [2, 3, 4, 0, 1],
    );
    assert.equal(details.pools[0].fee, 0.3);
    assert.equal(details.pools[0].pair, "usdt-wrap.alcor_tlm-alien.worlds");
    assert.equal(details.pools[0].baseContract, base.contract);
    assert.equal(details.pools[0].baseReserve, "4287701.3093");
    assert.equal(details.pools[0].quoteContract, quote.contract);
    assert.equal(details.pools[0].quoteReserve, "1.000000");
    assert.equal(details.pools[0].apr, 8.1565);
    assert.equal(details.pools[1].apr, 0);
    assert.equal(details.pools[2].apr, null);
    assert.equal(details.pools[3].tvl, null);
    assert.deepEqual(await get(), details);
    expect(fetch).toHaveBeenCalledOnce();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 301_000);
    assert.deepEqual(await get(), details);
    assert.deepEqual(await get(), details);
    expect(fetch).toHaveBeenCalledTimes(2);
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
      getCacheData.mockReturnValue({ tokens: [] });
      const original = globalThis.fetch;
      vi.spyOn(globalThis, "fetch").mockImplementation((url, options) =>
        String(url).startsWith("https://api.alcor.exchange/")
          ? Promise.resolve(new Response("", { status: 503 }))
          : original(url, options),
      );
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
  const market: AnalyticsToken = {
    token_id: "test-test.token",
    contract: "test.token",
    symbol: "TEST",
    decimals: 4,
    price_usd: 0.0005,
    price_reliable: true,
    trusted: true,
    scam: false,
    change_24h: 0,
    volume_usd: { total: 2000 },
    tvl_usd: 1500,
    holders: { count: 42 },
    markets: 1,
    pools: 4,
  };
  const waxfp = [
    { contract: "test.token", symbol: "TEST", name: "Preferred", logo: "" },
  ];
  const eosCafe = [
    {
      chain: "wax",
      account: "test.token",
      symbol: "TEST",
      name: "Other name",
      logo: "test.png",
    },
    { chain: "wax", account: "other.token", symbol: "TEST", name: "Other" },
    { chain: "eos", account: "unused", symbol: "TEST" },
  ];
  const page = (items: AnalyticsToken[]) => ({
    chain: "wax",
    window: "24h",
    page: 1,
    total: items.length,
    items,
  });
  const cache = () => {
    const data = structuredClone(initialState.cacheData);
    data.statistics.market_data = {
      current_price: { usd: 0.004 },
      market_cap: { usd: 25 },
      fully_diluted_valuation: { usd: 30 },
      price_change_percentage_24h: 1,
    };
    return data;
  };

  it("merges listings by contract and keeps pricing independent of registry and chain calls", async () => {
    const state = cache();
    const fetch = vi
      .spyOn(FetchManager, "get")
      .mockResolvedValueOnce(page([market]))
      .mockResolvedValueOnce(waxfp)
      .mockResolvedValueOnce(eosCafe);
    const chain = vi.spyOn(blockchain, "getTableRows").mockResolvedValue({
      rows: [{ supply: "100000.0000 TEST", max_supply: "200000.0000 TEST" }],
    });
    await tokenHelper.refreshTokens(state);
    expect(chain).not.toHaveBeenCalled();
    assert.equal(state.tokens.length, 3);
    const token = state.tokens.find((row) => row.account === "test.token")!;
    assert.deepEqual(token.metadata, { name: "Preferred", logo: "test.png" });
    assert.equal(token.marketdata.price, 0.125);
    assert.equal(token.marketdata.change_24hr, 0);
    assert.equal(token.marketdata.volume_24hr_usd, 2000);
    assert.equal(token.marketdata.volume_24hr, null);
    assert.equal(token.marketdata.tvl_usd, 1500);
    assert.equal(token.holders_count, 42);
    assert.equal(token.trusted, true);
    assert.equal(
      state.tokens.find((row) => row.account === "other.token")!.marketdata
        .price_usd,
      null,
    );
    await tokenHelper.refreshSupplies(state);
    expect(chain).toHaveBeenCalledWith({
      code: "test.token",
      scope: "TEST",
      table: "stat",
      limit: 1,
    });
    assert.equal(token.rank, 1);
    assert.equal(token.marketdata.marketcap_usd, 50);
    state.supplyRefreshAt = {};
    chain
      .mockResolvedValueOnce({
        rows: [{ supply: "0x10 TEST", max_supply: "200000.0000 TEST" }],
      })
      .mockRejectedValue(new Error("RPC unavailable"));
    await tokenHelper.refreshSupplies(state);
    fetch.mockResolvedValueOnce(page([{ ...market, price_usd: 0.001 }]));
    await tokenHelper.refreshTokens(state);
    expect(fetch).toHaveBeenCalledTimes(4);
    assert.equal(state.tokens[0].marketdata.marketcap_usd, 100);
    assert.equal(state.tokens[0].supply.precision, 4);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 901_000);
    fetch
      .mockResolvedValueOnce(page([market]))
      .mockRejectedValue(new Error("Registries unavailable"));
    await tokenHelper.refreshTokens(state);
    const next = state.tokens;
    expect(fetch).toHaveBeenCalledTimes(7);
    assert.deepEqual(next[0].metadata, token.metadata);
    assert.equal(next.length, 3);
  });

  it.each([false, true])(
    "isolates indicative and flagged prices from valuations (scam=%s)",
    async (scam) => {
      const state = cache();
      vi.spyOn(FetchManager, "get")
        .mockResolvedValueOnce(
          page([{ ...market, scam, price_reliable: scam }]),
        )
        .mockResolvedValueOnce(waxfp)
        .mockResolvedValueOnce(eosCafe);
      await tokenHelper.refreshTokens(state);
      vi.spyOn(blockchain, "getTableRows").mockResolvedValue({
        rows: [{ supply: "100 TEST", max_supply: "200 TEST" }],
      });
      await tokenHelper.refreshSupplies(state);
      const { marketdata } = state.tokens.find(
        (t) => t.account === "test.token",
      )!;
      assert.equal(marketdata.price_usd, null);
      assert.equal(marketdata.indicative_price_usd, scam ? null : 0.0005);
      assert.equal(marketdata.marketcap_usd, null);
      assert.equal(
        tokenHelper.tokenStats(state.tokens, state.statistics.market_data)
          .token_tokens_market_cap_usd,
        25,
      );
    },
  );

  it.each(["missing", "expired"])(
    "uses Alcor WAX without fabricating a cap when CoinGecko is %s",
    async (condition) => {
      const state = cache();
      const wax = {
        ...market,
        symbol: "WAX",
        contract: "eosio.token",
        token_id: "wax-eosio.token",
        price_usd: 0.002,
      };
      vi.spyOn(FetchManager, "get")
        .mockRejectedValueOnce(new Error("CoinGecko unavailable"))
        .mockResolvedValueOnce(page([wax, market]))
        .mockResolvedValueOnce(waxfp)
        .mockResolvedValueOnce(eosCafe);
      const gecko = await tokenHelper.getMarketData();
      if (condition === "missing") state.statistics.market_data = gecko;
      else state.marketDataUpdatedAt = Date.now() - 3_600_001;
      await tokenHelper.refreshTokens(state);
      assert.equal(
        tokenHelper.tokenStats(state.tokens, state.statistics.market_data)
          .token_price_usd,
        0.002,
      );
      assert.equal(
        state.tokens.find((t) => t.account === "eosio.token")!.marketdata
          .marketcap_usd,
        null,
      );
      assert.equal(
        state.tokens.find((t) => t.account === "test.token")!.marketdata.price,
        0.25,
      );
    },
  );

  it("keeps the previous snapshot when pagination is partial, duplicate, or fails", async () => {
    const state = cache();
    const fetch = vi
      .spyOn(FetchManager, "get")
      .mockResolvedValueOnce(page([market]))
      .mockResolvedValueOnce(waxfp)
      .mockResolvedValueOnce(eosCafe);
    await tokenHelper.refreshTokens(state);
    const snapshot = state.tokens;
    for (const invalid of [
      page([]),
      page([market, market]),
      page([{ ...market, price_usd: -1 }]),
      page([{ ...market, volume_usd: { total: NaN } }]),
      { ...page([market]), total: 2 },
      { ...page([market]), chain: "eos" },
    ]) {
      fetch.mockResolvedValueOnce(invalid);
      await tokenHelper.refreshTokens(state);
      assert.equal(state.tokens, snapshot);
    }
    fetch.mockRejectedValueOnce(new Error("Offline"));
    await tokenHelper.refreshTokens(state);
    assert.equal(state.tokens, snapshot);
  });

  it("reads every page and bounds supply requests while prices refresh", async () => {
    const state = cache();
    const rows = Array.from({ length: 501 }, (_, i) => {
      const contract = "a" + i.toString(5).replaceAll("0", "5");
      return { ...market, contract, token_id: "test-" + contract };
    });
    const fetch = vi
      .spyOn(FetchManager, "get")
      .mockResolvedValueOnce({ ...page(rows.slice(0, 500)), total: 501 })
      .mockResolvedValueOnce(waxfp)
      .mockResolvedValueOnce(eosCafe)
      .mockResolvedValueOnce({ ...page(rows.slice(500)), total: 501, page: 2 });
    await tokenHelper.refreshTokens(state);
    expect(fetch).toHaveBeenLastCalledWith(
      expect.stringContaining("limit=500&page=2"),
    );
    assert.equal(state.tokens.length, 504);
    let resume!: () => void;
    const gate = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const rpc = vi
      .spyOn(blockchain, "getTableRows")
      .mockImplementation(async () => {
        await gate;
        return { rows: [{ supply: "1000 TEST", max_supply: "2000 TEST" }] };
      });
    const pending = tokenHelper.refreshSupplies(state);
    expect(rpc).toHaveBeenCalledTimes(6);
    fetch.mockResolvedValueOnce(page([{ ...market, price_usd: 0.25 }]));
    await tokenHelper.refreshTokens(state);
    resume();
    await pending;
    assert.equal(state.tokens[0].marketdata.marketcap_usd, 250);
    expect(rpc).toHaveBeenCalledTimes(504);
  });
});
