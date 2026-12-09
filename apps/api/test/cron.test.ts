import assert from "node:assert/strict";
import { beforeEach, describe, expect, it, vi } from "vitest";
import config from "../src/config/config.js";
import crons from "../src/crons/index.js";

const { generateTokensRank, getState, setState } = vi.hoisted(() => ({
  generateTokensRank: vi.fn(),
  getState: vi.fn(),
  setState: vi.fn(),
}));

vi.mock("../src/helpers/token.js", () => ({ default: { generateTokensRank } }));
vi.mock("node-global-storage", () => ({ default: { get: getState, set: setState } }));

interface TokenFixture {
  symbol: string;
  metadata?: { logo: string };
}

interface CronFixture {
  schedule: string;
  onTick: () => unknown;
  start: boolean;
  fireOnTick: ReturnType<typeof vi.fn<() => unknown>>;
}

const jobs: CronFixture[] = [];

// Exercise the actual startup and refresh callbacks without timers or network requests.
vi.mock("cron", () => ({
  default: {
    CronJob: function (schedule: string, onTick: () => unknown, _onComplete: unknown, start: boolean) {
      const job = { schedule, onTick, start, fireOnTick: vi.fn(() => onTick()) };
      jobs.push(job);
      return job;
    },
  },
}));

describe("Token cron startup", () => {
  const generatedTokens = [
    { symbol: "WAX", metadata: { logo: "https://example.com/wax.png" } },
  ];
  const cacheStorage = { setItem: vi.fn().mockResolvedValue(undefined) };
  const cacheData = {
    statistics: {
      total_accounts: 1,
      atomicassets: { assets_count: 1 },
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
    generateTokensRank.mockResolvedValue(generatedTokens);
    getState.mockImplementation((key: string) => {
      if (key === "cacheData") return cacheData;
      if (key === "cacheStorage") return cacheStorage;
      return {};
    });
  });

  for (const tokens of [undefined, []]) {
    it(`populates ${tokens === undefined ? "a missing" : "an empty"} mainnet token cache immediately`, async () => {
      cacheData.tokens = tokens;
      crons.createCronJobs();

      const job = jobs.find((job) => job.schedule === "0 */6 * * *");
      assert.ok(job, "the six-hour token refresh must be scheduled");
      assert.equal(job.start, true);
      expect(job.fireOnTick).toHaveBeenCalledOnce();
      await job.fireOnTick.mock.results[0].value;

      expect(generateTokensRank).toHaveBeenCalledOnce();
      assert.deepEqual(cacheData.tokens, generatedTokens);
      expect(cacheStorage.setItem).toHaveBeenCalledWith("cacheData", cacheData);
      expect(setState).toHaveBeenCalledWith("cacheData", cacheData);
    });
  }

  it("preserves a populated cache on startup and still refreshes on schedule", async () => {
    const existingTokens = [{ symbol: "EXISTING" }];
    cacheData.tokens = existingTokens;
    crons.createCronJobs();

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
    crons.createCronJobs();

    assert.equal(
      jobs.some((job) => job.schedule === "0 */6 * * *"),
      false,
    );
    expect(generateTokensRank).not.toHaveBeenCalled();
    expect(cacheStorage.setItem).not.toHaveBeenCalled();
  });
});
