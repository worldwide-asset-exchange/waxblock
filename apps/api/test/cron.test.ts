import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import config from "../src/config/config.js";
import crons from "../src/crons/index.js";
import blockchain from "../src/services/blockchainApiManager.js";
import type { CacheData } from "../src/types/state.js";

const { generateTokensRank, getCacheData } = vi.hoisted(() => ({
  generateTokensRank: vi.fn(),
  getCacheData: vi.fn(),
}));

vi.mock("../src/helpers/token.js", () => ({ default: { generateTokensRank } }));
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
    tokens: [] as TokenFixture[] | undefined,
  };

  beforeEach(() => {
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
    generateTokensRank.mockResolvedValue(generatedTokens);
    getCacheData.mockReturnValue(cacheData);
  });

  afterEach(() => crons.stopCronJobs());

  it("skips block requests until chain info is available", async () => {
    const getBlock = vi
      .spyOn(blockchain, "getBlock")
      .mockRejectedValue(new Error("Unexpected block request"));
    try {
      crons.createCronJobs(io);
      const job = jobs.find(({ schedule }) => schedule === "*/2 * * * * *");
      assert.ok(job);
      await job.onTick();
      expect(getBlock).not.toHaveBeenCalled();
    } finally {
      getBlock.mockRestore();
    }
  });

  for (const tokens of [undefined, []]) {
    it(`populates ${tokens === undefined ? "a missing" : "an empty"} mainnet token cache immediately`, async () => {
      cacheData.tokens = tokens;
      crons.createCronJobs(io);

      const job = jobs.find((job) => job.schedule === "0 */6 * * *");
      assert.ok(job, "the six-hour token refresh must be scheduled");
      assert.equal(job.start, true);
      expect(job.fireOnTick).toHaveBeenCalledOnce();
      await job.fireOnTick.mock.results[0].value;

      expect(generateTokensRank).toHaveBeenCalledOnce();
      assert.deepEqual(cacheData.tokens, generatedTokens);
    });
  }

  it("preserves a populated cache on startup and still refreshes on schedule", async () => {
    const existingTokens = [{ symbol: "EXISTING" }];
    cacheData.tokens = existingTokens;
    crons.createCronJobs(io);

    const job = jobs.find((job) => job.schedule === "0 */6 * * *");
    assert.ok(job);
    assert.equal(job.start, true);
    expect(job.fireOnTick).not.toHaveBeenCalled();
    expect(generateTokensRank).not.toHaveBeenCalled();
    assert.equal(cacheData.tokens, existingTokens);

    await job.onTick();
    assert.deepEqual(cacheData.tokens, generatedTokens);
    expect(generateTokensRank).toHaveBeenCalledOnce();
  });

  it("does not create or run the mainnet token job on testnet", () => {
    config.network_type = "testnet";
    crons.createCronJobs(io);

    assert.equal(
      jobs.some((job) => job.schedule === "0 */6 * * *"),
      false,
    );
    expect(generateTokensRank).not.toHaveBeenCalled();
  });

  it("stops scheduling and waits for an in-flight refresh to update the cache", async () => {
    let finishRefresh!: (tokens: TokenFixture[]) => void;
    generateTokensRank.mockReturnValueOnce(
      new Promise<TokenFixture[]>((resolve) => {
        finishRefresh = resolve;
      }),
    );
    crons.createCronJobs(io);

    const drained = vi.fn();
    const stopping = crons.stopCronJobs().then(drained);
    await Promise.resolve();
    expect(drained).not.toHaveBeenCalled();
    for (const job of jobs) expect(job.stop).toHaveBeenCalledOnce();

    finishRefresh(generatedTokens);
    await stopping;
    assert.deepEqual(cacheData.tokens, generatedTokens);
  });

  it("bounds the wait when a refresh stalls during shutdown", async () => {
    vi.useFakeTimers();
    let finishRefresh!: (tokens: TokenFixture[]) => void;
    generateTokensRank.mockReturnValueOnce(
      new Promise<TokenFixture[]>((resolve) => {
        finishRefresh = resolve;
      }),
    );
    crons.createCronJobs(io);
    const tokenJob = jobs.find(({ schedule }) => schedule === "0 */6 * * *");
    assert.ok(tokenJob);

    try {
      const stopping = crons.stopCronJobs();
      await vi.advanceTimersByTimeAsync(5_000);
      await stopping;
      assert.deepEqual(cacheData.tokens, []);
    } finally {
      finishRefresh(generatedTokens);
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
