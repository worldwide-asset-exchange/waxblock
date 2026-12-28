import assert from "node:assert/strict";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import config from "../src/config/config.js";
import crons from "../src/crons/index.js";
import proxyHelper from "../src/helpers/proxy.js";
import tokenHelper from "../src/helpers/token.js";
import createBlocksJob from "../src/jobs/blocks.js";
import blockchain from "../src/services/blockchainApiManager.js";
import { state } from "../src/state.js";
import type { CacheData } from "../src/types/state.js";

const { refreshTokens, getCacheData } = vi.hoisted(() => ({
  refreshTokens: vi.fn(),
  getCacheData: vi.fn(),
}));

vi.mock("../src/helpers/token.js", () => ({
  default: {
    refreshTokens,
    refreshSupplies: vi.fn(),
    getMarketData: vi.fn(),
  },
}));
vi.mock("../src/state.js", () => ({
  state: {
    get cacheData() {
      return getCacheData();
    },
  },
}));

interface TokenFixture {
  symbol: string;
  metadata?: { logo: string };
}

interface CronFixture {
  schedule: string;
  onTick: () => unknown;
  start: boolean;
  stop: ReturnType<typeof vi.fn>;
  fireOnTick: ReturnType<typeof vi.fn<() => unknown>>;
}

const jobs: CronFixture[] = [];

// Exercise the actual startup and refresh callbacks without timers or network requests.
vi.mock("cron", () => ({
  default: {
    CronJob: function (
      schedule: string,
      onTick: () => unknown,
      _onComplete: unknown,
      start: boolean,
    ) {
      const job = {
        schedule,
        onTick,
        start,
        stop: vi.fn(),
        fireOnTick: vi.fn(() => onTick()),
      };
      jobs.push(job);
      return job;
    },
  },
}));

describe("API cron startup", () => {
  const generatedTokens = [
    { symbol: "WAX", metadata: { logo: "https://example.com/wax.png" } },
  ];
  const io = { emit: vi.fn(), to: vi.fn() };
  const getTransfersCount = vi.spyOn(
    blockchain,
    "getAtomicAssetsTransfersCount",
  );
  const initialAtomicStats: CacheData["statistics"]["atomicassets"] = {
    assets_count: 1,
    assets_count_timestamp: null,
    transfers_24h: 0,
  };
  const cacheData = {
    statistics: {
      total_accounts: 1,
      atomicassets: initialAtomicStats,
      market_data: {},
    },
    producers: [{}],
    proxies: [{}],
    tokensUpdatedAt: Date.now(),
    marketDataUpdatedAt: Date.now(),
    tokens: [] as TokenFixture[] | undefined,
  };

  beforeEach(() => {
    delete state.refreshFailures;
    vi.clearAllMocks();
    jobs.length = 0;
    config.network_type = "mainnet";
    cacheData.tokens = [];
    cacheData.statistics.atomicassets = {
      ...initialAtomicStats,
      transfers_24h_updated_at: Date.now(),
    };
    getTransfersCount
      .mockReset()
      .mockResolvedValue({ data: "44033", query_time: 0 });
    refreshTokens.mockResolvedValue(true);
    getCacheData.mockReturnValue(cacheData);
  });

  afterEach(() => crons.stopCronJobs());

  it("requests one global row for RAM and CPU statistics", async () => {
    crons.createCronJobs(io);
    const job = jobs.find((job) => job.schedule === "*/10 * * * * *");
    assert.ok(job);
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        rows: [
          { total_ram_bytes_reserved: 123, max_transaction_cpu_usage: 456 },
        ],
      }),
    );
    try {
      await job.onTick();
      expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
        code: "eosio",
        scope: "eosio",
        table: "global",
        limit: 1,
      });
    } finally {
      fetch.mockRestore();
    }
  });

  it("skips block requests until chain info is available", async () => {
    const getBlock = vi
      .spyOn(blockchain, "getBlock")
      .mockRejectedValue(new Error("Unexpected block request"));
    try {
      await createBlocksJob(io)();
      expect(getBlock).not.toHaveBeenCalled();
    } finally {
      getBlock.mockRestore();
    }
  });

  for (const tokens of [undefined, []]) {
    it(`refreshes ${tokens === undefined ? "a missing" : "an empty"} mainnet token cache immediately`, async () => {
      cacheData.tokens = tokens;
      crons.createCronJobs(io);

      const job = jobs.filter((job) => job.schedule === "*/5 * * * *")[1];
      assert.ok(job, "the five-minute token refresh must be scheduled");
      assert.equal(job.start, true);
      expect(job.fireOnTick).toHaveBeenCalledOnce();
      await job.fireOnTick.mock.results[0].value;

      expect(refreshTokens).toHaveBeenCalledOnce();
      expect(refreshTokens).toHaveBeenCalledWith(cacheData);
    });
  }

  it("preserves a populated cache on startup and still refreshes on schedule", async () => {
    const existingTokens = [{ symbol: "EXISTING" }];
    cacheData.tokens = existingTokens;
    crons.createCronJobs(io);

    const job = jobs.filter((job) => job.schedule === "*/5 * * * *")[1];
    assert.ok(job);
    assert.equal(job.start, true);
    expect(job.fireOnTick).not.toHaveBeenCalled();
    expect(refreshTokens).not.toHaveBeenCalled();
    assert.equal(cacheData.tokens, existingTokens);

    await job.onTick();
    expect(refreshTokens).toHaveBeenCalledOnce();
  });

  it("retains the last CoinGecko quote when a refresh fails", async () => {
    const market = {
      current_price: { usd: 0.004 },
      market_cap: { usd: 100 },
      fully_diluted_valuation: { usd: 110 },
      price_change_percentage_24h: 0,
    };
    vi.mocked(tokenHelper.getMarketData)
      .mockResolvedValueOnce(market)
      .mockResolvedValueOnce(null);
    crons.createCronJobs(io);
    const gecko = jobs.find((job) => job.schedule === "*/5 * * * *")!;
    await gecko.onTick();
    await gecko.onTick();
    assert.deepEqual(cacheData.statistics.market_data, market);
    expect(state.refreshFailures?.market_data).toEqual(expect.any(Number));
  });

  it("keeps the last proxy ranking and its timestamp when the next response is empty", async () => {
    const refresh = vi
      .spyOn(proxyHelper, "generateProxiesRank")
      .mockResolvedValueOnce([{ owner: "alice" }])
      .mockResolvedValueOnce([]);
    const cache = { ...cacheData, proxiesUpdatedAt: 1 };
    getCacheData.mockReturnValue(cache);
    try {
      crons.createCronJobs(io);
      const job = jobs.find((job) => job.schedule === "*/30 * * * *")!;
      await job.onTick();
      const updated = cache.proxiesUpdatedAt;
      expect(updated).toBeGreaterThan(1);
      await job.onTick();
      expect(cache.proxies).toEqual([{ owner: "alice" }]);
      expect(cache.proxiesUpdatedAt).toBe(updated);
      expect(state.refreshFailures?.proxies).toBeGreaterThanOrEqual(updated);
    } finally {
      refresh.mockRestore();
    }
  });

  it("refreshes prices during a long supply scan without starting another", async () => {
    let finish!: () => void;
    const supplies = vi.mocked(tokenHelper.refreshSupplies).mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    cacheData.tokens = generatedTokens;
    crons.createCronJobs(io);
    const job = jobs.filter((job) => job.schedule === "*/5 * * * *")[1];
    const first = job.onTick();
    await Promise.resolve();
    await job.onTick();
    finish();
    await first;
    expect(refreshTokens).toHaveBeenCalledTimes(2);
    expect(supplies).toHaveBeenCalledOnce();
  });

  it("does not create or run the mainnet token job on testnet", () => {
    config.network_type = "testnet";
    crons.createCronJobs(io);

    assert.equal(
      jobs.filter((job) => job.schedule === "*/5 * * * *").length,
      1,
    );
    expect(refreshTokens).not.toHaveBeenCalled();
  });

  it("stops scheduling and waits for an in-flight refresh to finish", async () => {
    let finishRefresh!: () => void;
    refreshTokens.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishRefresh = resolve;
      }),
    );
    crons.createCronJobs(io);

    const drained = vi.fn();
    const stopping = crons.stopCronJobs().then(drained);
    await Promise.resolve();
    expect(drained).not.toHaveBeenCalled();
    for (const job of jobs) expect(job.stop).toHaveBeenCalledOnce();

    finishRefresh();
    await stopping;
  });

  it("bounds the wait when a refresh stalls during shutdown", async () => {
    vi.useFakeTimers();
    let finishRefresh!: () => void;
    refreshTokens.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishRefresh = resolve;
      }),
    );
    crons.createCronJobs(io);
    const tokenJob = jobs.filter((job) => job.schedule === "*/5 * * * *")[1];
    assert.ok(tokenJob);

    try {
      const drained = vi.fn();
      const stopping = crons.stopCronJobs().then(drained);
      await vi.advanceTimersByTimeAsync(4_999);
      expect(drained).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      await stopping;
    } finally {
      finishRefresh();
      await tokenJob.fireOnTick.mock.results[0].value;
      vi.useRealTimers();
    }
  });

  it("refreshes legacy transfer counts at startup without overlapping an hourly tick", async () => {
    cacheData.tokens = generatedTokens;
    delete cacheData.statistics.atomicassets.transfers_24h_updated_at;
    crons.createCronJobs(io);

    const job = jobs.find(({ schedule }) => schedule === "0 */1 * * *");
    assert.ok(job);
    assert.equal(job.start, true);
    expect(job.fireOnTick).toHaveBeenCalledOnce();
    await job.onTick();
    await job.fireOnTick.mock.results[0].value;

    expect(getTransfersCount).toHaveBeenCalledOnce();
    assert.equal(cacheData.statistics.atomicassets.transfers_24h, "44033");
    assert.ok(cacheData.statistics.atomicassets.transfers_24h_updated_at);
    expect(io.emit).toHaveBeenCalledWith("statistics", cacheData.statistics);
  });

  it("keeps a recently refreshed zero until the next hourly tick", async () => {
    cacheData.tokens = generatedTokens;
    crons.createCronJobs(io);

    const job = jobs.find(({ schedule }) => schedule === "0 */1 * * *");
    assert.ok(job);
    expect(job.fireOnTick).not.toHaveBeenCalled();
    expect(getTransfersCount).not.toHaveBeenCalled();
    assert.equal(cacheData.statistics.atomicassets.transfers_24h, 0);

    await job.onTick();
    expect(getTransfersCount).toHaveBeenCalledOnce();
    assert.equal(cacheData.statistics.atomicassets.transfers_24h, "44033");
  });

  it("retains a stale transfer count on failure and retries on the next hourly tick", async () => {
    cacheData.tokens = generatedTokens;
    const staleStats = {
      ...initialAtomicStats,
      transfers_24h: 150,
      transfers_24h_updated_at: Date.now() - 2 * 60 * 60 * 1000,
    };
    cacheData.statistics.atomicassets = staleStats;
    getTransfersCount.mockRejectedValueOnce(
      new Error("AtomicAssets unavailable"),
    );
    crons.createCronJobs(io);

    const job = jobs.find(({ schedule }) => schedule === "0 */1 * * *");
    assert.ok(job);
    expect(job.fireOnTick).toHaveBeenCalledOnce();
    await job.fireOnTick.mock.results[0].value;
    assert.deepEqual(cacheData.statistics.atomicassets, staleStats);

    await job.onTick();
    expect(getTransfersCount).toHaveBeenCalledTimes(2);
    assert.equal(cacheData.statistics.atomicassets.transfers_24h, "44033");
  });
});
