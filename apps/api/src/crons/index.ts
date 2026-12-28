import cron, { type CronJob } from "cron";
import type { Server } from "socket.io";

import config from "../config/config.js";
import producerHelper from "../helpers/producer.js";
import proxyHelper from "../helpers/proxy.js";
import tokenHelper from "../helpers/token.js";
import createBlocksJob from "../jobs/blocks.js";
import chainInfoJob from "../jobs/chainInfo.js";
import { logger } from "../server.js";
import BlockchainApiManager from "../services/blockchainApiManager.js";
import { state } from "../state.js";
import type { ApiState } from "../types/state.js";

function recordFailure(job: keyof NonNullable<ApiState["refreshFailures"]>) {
  state.refreshFailures ??= {};
  state.refreshFailures[job] = Date.now();
}

const HOUR_MS = 60 * 60 * 1000;
const SHUTDOWN_REFRESH_TIMEOUT_MS = 5_000;

const refreshJobs: CronJob[] = [];
const activeRefreshes = new Set<Promise<void>>();
const realtimeJobs: CronJob[] = [];

const trackRefresh = (refresh: () => Promise<void>) => () => {
  const pending = refresh().finally(() => activeRefreshes.delete(pending));
  activeRefreshes.add(pending);
  return pending;
};

const scheduleRefresh = (schedule: string, refresh: () => Promise<void>) => {
  const job = new cron.CronJob(schedule, trackRefresh(refresh), null, true);
  refreshJobs.push(job);
  return job;
};

const createCronJobs = (io: Pick<Server, "emit" | "to">) => {
  const blocksJob = createBlocksJob(io);
  const chainInfoCronJob = new cron.CronJob(
    "* * * * * *",
    trackRefresh(async () => {
      await chainInfoJob(io);
      await blocksJob();
    }),
    null,
    false,
  );

  const marketDataCronJob = scheduleRefresh("*/5 * * * *", async function () {
    try {
      const marketData = await tokenHelper.getMarketData();
      if (!marketData) return recordFailure("market_data");
      const { cacheData } = state;
      cacheData.marketDataUpdatedAt = Date.now();
      const wax = cacheData.tokens?.find(
        (token) => token.key === "WAX-wax-eosio.token",
      );
      if (wax?.marketdata)
        Object.assign(wax.marketdata, {
          price_usd: marketData.current_price.usd,
          price_reliable: true,
          marketcap_usd: marketData.market_cap.usd,
          change_24hr: marketData.price_change_percentage_24h,
        });
      cacheData.statistics = {
        ...cacheData.statistics,
        token_price: marketData.current_price.usd,
        market_data: marketData,
      };

      io.emit("statistics", cacheData.statistics);
    } catch (err) {
      recordFailure("market_data");
      logger.warn({ err }, "Market data refresh failed");
    }
  });

  const totalAccountsCountCronJob = scheduleRefresh(
    "0 0 * * *",
    async function () {
      try {
        const total_accounts = await BlockchainApiManager.getUserCount();
        const { cacheData } = state;
        cacheData.statistics = {
          ...cacheData.statistics,
          total_accounts: total_accounts,
          total_accounts_change:
            total_accounts -
            (cacheData.statistics.total_accounts || total_accounts),
        };

        io.emit("statistics", cacheData.statistics);
      } catch (err) {
        logger.warn({ err }, "Account count refresh failed");
      }
    },
  );

  scheduleRefresh("*/10 * * * * *", async function () {
    try {
      const global = await BlockchainApiManager.getTableRows<{
        total_ram_bytes_reserved: number | string;
        max_transaction_cpu_usage: number | string;
      }>({
        code: "eosio",
        scope: "eosio",
        table: "global",
        limit: 1,
      }).catch((err) => {
        logger.warn({ err }, "global getTableRows error");
      });
      const total_ram =
        global && global.rows ? global.rows[0].total_ram_bytes_reserved : 0;
      const cpu_limit =
        global && global.rows ? global.rows[0].max_transaction_cpu_usage : 0;

      const { cacheData } = state;
      cacheData.statistics = {
        ...cacheData.statistics,
        total_ram: total_ram,
        cpu_limit: cpu_limit,
      };

      io.emit("statistics", cacheData.statistics);
    } catch (err) {
      logger.warn({ err }, "RAM and CPU statistics refresh failed");
    }
  });

  const producersCronJob = scheduleRefresh("*/45 * * * *", async function () {
    try {
      const producerData = await producerHelper.generateProducersRank();
      if (!producerData.producers.length)
        throw new Error("Empty producer ranking");
      const { cacheData } = state;

      // Store both the producer list and metadata
      cacheData.producers = producerData.producers;
      cacheData.producersUpdatedAt = Date.now();
      cacheData.producer_metadata = {
        active_producer_count: producerData.active_producer_count,
        num_standby_slots: producerData.num_standby_slots,
        weighted_voting_enabled: producerData.weighted_voting_enabled,
        guilds_contract: producerData.guilds_contract,
        bp_score_scaling_factor: producerData.bp_score_scaling_factor,
      };
    } catch (error) {
      recordFailure("producers");
      logger.error({ err: error }, "producers cron error");
    }
  });

  const proxiesCronJob = scheduleRefresh("*/30 * * * *", async function () {
    try {
      const proxies = await proxyHelper.generateProxiesRank();
      if (!Array.isArray(proxies) || !proxies.length)
        throw new Error("Empty proxy ranking");
      const { cacheData } = state;
      cacheData.proxies = proxies;
      cacheData.proxiesUpdatedAt = Date.now();
    } catch (err) {
      recordFailure("proxies");
      logger.warn({ err }, "Proxy refresh failed");
    }
  });

  //Only mainnet crons
  let tokensCronJob;
  if (config.network_type === "mainnet") {
    let refreshingTokens = false;
    let refreshingSupplies = false;
    tokensCronJob = scheduleRefresh("*/5 * * * *", async function () {
      if (refreshingTokens) return;
      refreshingTokens = true;
      const { cacheData } = state;
      try {
        if (!(await tokenHelper.refreshTokens(cacheData)))
          recordFailure("tokens");
      } catch (err) {
        recordFailure("tokens");
        logger.warn({ err }, "Token refresh failed");
      } finally {
        refreshingTokens = false;
      }

      if (refreshingSupplies || !cacheData.tokens?.length) return;
      refreshingSupplies = true;
      try {
        await tokenHelper.refreshSupplies(cacheData);
      } catch (err) {
        logger.warn({ err }, "Token supply refresh failed");
      } finally {
        refreshingSupplies = false;
      }
    });
  }

  let refreshingAtomicTransfers = false;
  const atomicassetsTransfersCountCronJob = scheduleRefresh(
    "0 */1 * * *",
    async function () {
      if (refreshingAtomicTransfers) return;
      refreshingAtomicTransfers = true;

      try {
        const refreshedAt = Date.now();
        const result = await BlockchainApiManager.getAtomicAssetsTransfersCount(
          {
            after: refreshedAt - 24 * HOUR_MS,
          },
        );
        if (result?.data == null)
          throw new Error("Missing AtomicAssets transfer count");

        const { cacheData } = state;
        cacheData.statistics = {
          ...cacheData.statistics,
          atomicassets: {
            ...cacheData.statistics.atomicassets,
            transfers_24h: result.data,
            transfers_24h_updated_at: refreshedAt,
          },
        };
        io.emit("statistics", cacheData.statistics);
      } catch (err) {
        recordFailure("atomic_transfers");
        logger.warn({ err }, "getAtomicAssetsTransfersCount error");
      } finally {
        refreshingAtomicTransfers = false;
      }
    },
  );

  const atomicassetsCountCronJob = scheduleRefresh(
    "0 */2 * * *",
    async function () {
      try {
        const cacheDataTmp = state.cacheData;
        const atomicassetsCount =
          await BlockchainApiManager.getAtomicAssetsCount({
            after:
              cacheDataTmp.statistics &&
              cacheDataTmp.statistics.atomicassets.assets_count_timestamp
                ? cacheDataTmp.statistics.atomicassets.assets_count_timestamp
                : config.data.atomicassets.assets_count_timestamp,
          }).catch((err) => {
            logger.warn({ err }, "getAtomicAssetsCount error");
          });

        const { cacheData } = state;
        cacheData.statistics = {
          ...cacheData.statistics,
          atomicassets: {
            ...cacheData.statistics.atomicassets,
            assets_count: atomicassetsCount
              ? Number(
                  cacheData.statistics.atomicassets.assets_count ||
                    config.data.atomicassets.assets_count,
                ) + Number(atomicassetsCount.data)
              : cacheData.statistics.atomicassets.assets_count,
            assets_count_timestamp: atomicassetsCount
              ? atomicassetsCount.query_time
              : cacheData.statistics.atomicassets.assets_count_timestamp,
          },
        };

        io.emit("statistics", cacheData.statistics);
      } catch (error) {
        logger.error({ err: error }, "AtomicAssets count refresh failed");
      }
    },
  );

  const topDappsCronJob = new cron.CronJob(
    "* * * * * *",
    function () {
      const { topDapps } = state;
      io.emit("topDapps", topDapps);
    },
    null,
    false,
  );

  realtimeJobs.push(chainInfoCronJob, topDappsCronJob);

  //Run important cron jobs immediately on startup if cache is empty
  (async () => {
    try {
      const { cacheData } = state;

      if (cacheData.statistics.total_accounts === 0) {
        totalAccountsCountCronJob.fireOnTick();
      }

      if (cacheData.statistics.atomicassets.assets_count === 0) {
        atomicassetsCountCronJob.fireOnTick();
      }

      const transfersUpdatedAt =
        cacheData.statistics.atomicassets.transfers_24h_updated_at ?? 0;
      if (Date.now() - transfersUpdatedAt >= HOUR_MS) {
        atomicassetsTransfersCountCronJob.fireOnTick();
      }

      if (
        !cacheData.statistics.market_data ||
        Date.now() - (cacheData.marketDataUpdatedAt ?? 0) >= 300_000
      ) {
        marketDataCronJob.fireOnTick();
      }

      if (!cacheData.producers || cacheData.producers.length === 0) {
        producersCronJob.fireOnTick();
      }

      if (!cacheData.proxies || cacheData.proxies.length === 0) {
        proxiesCronJob.fireOnTick();
      }

      //Only mainnet crons
      if (tokensCronJob) {
        if (
          !cacheData.tokens?.length ||
          Date.now() - (cacheData.tokensUpdatedAt ?? 0) >= 300_000
        ) {
          tokensCronJob.fireOnTick();
        }
      }
    } catch (err) {
      logger.warn({ err }, "Failed to start initial cache refreshes");
    }
  })();
};

const startRealtimeCronJobs = () => {
  state.realtime ??= { startedAt: Date.now() };
  realtimeJobs.forEach((job) => job.start());
};

const stopRealtimeCronJobs = () => {
  delete state.realtime;
  realtimeJobs.forEach((job) => job.stop());
};

const stopCronJobs = async () => {
  delete state.realtime;
  for (const job of [...refreshJobs.splice(0), ...realtimeJobs.splice(0)]) {
    job.stop();
  }
  if (activeRefreshes.size === 0) return;

  let timeout: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      Promise.allSettled(activeRefreshes),
      new Promise<void>((resolve) => {
        timeout = setTimeout(resolve, SHUTDOWN_REFRESH_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
};

export default {
  createCronJobs,
  startRealtimeCronJobs,
  stopRealtimeCronJobs,
  stopCronJobs,
};
