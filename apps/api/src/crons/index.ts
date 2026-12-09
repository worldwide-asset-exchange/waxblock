import cron, { type CronJob } from "cron";
import logger from "../config/logger.js";
import config from "../config/config.js";
import BlockchainApiManager from "../services/blockchainApiManager.js";
import globals from "node-global-storage";
import moment from "moment";
import producerHelper from "../helpers/producer.js";
import proxyHelper from "../helpers/proxy.js";
import tokenHelper from "../helpers/token.js";

import chainInfoJob from "../jobs/chainInfo.js";
import blocksJob from "../jobs/blocks.js";

const HOUR_MS = 60 * 60 * 1000;

let cronJobs: CronJob[] = [];
const createCronJobs = () => {
    const io = globals.get("io");
    const cacheStorage = globals.get("cacheStorage");

    const chainInfoCronJob = new cron.CronJob(
        "* * * * * *",
        chainInfoJob,
        null,
        false
    );

    const marketDataCronJob = new cron.CronJob(
        "*/5 * * * *",
        async function () {
            try {
                const marketData = await tokenHelper.getMarketData();
                const market_data = {
                    current_price: {
                        usd: marketData ? marketData.current_price.usd : 0
                    },
                    market_cap: {
                        usd: marketData ? marketData.market_cap.usd : 0
                    },
                    fully_diluted_valuation: {
                        usd: marketData ? marketData.fully_diluted_valuation.usd : 0
                    },
                    price_change_percentage_24h: marketData ? marketData.price_change_percentage_24h : 0
                };

                const cacheData = globals.get("cacheData");
                cacheData.statistics = {
                    ...cacheData.statistics,
                    token_price: market_data.current_price.usd,
                    market_data: market_data
                };

                cacheStorage
                    .setItem("cacheData", cacheData)
                    .catch((err) => logger.error({ err }, "token_price statistics cacheData set error"));
                io.emit("statistics", cacheData.statistics);
            } catch {}
        },
        null,
        true
    );

    const totalAccountsCountCronJob = new cron.CronJob(
        "0 0 * * *",
        async function () {
            try {
                const total_accounts = await BlockchainApiManager.getUserCount();
                const cacheData = globals.get("cacheData");
                cacheData.statistics = {
                    ...cacheData.statistics,
                    total_accounts: total_accounts,
                    total_accounts_change: (total_accounts - (cacheData.statistics.total_accounts || total_accounts))
                };

                cacheStorage
                    .setItem("cacheData", cacheData)
                    .catch((err) => logger.error({ err }, "total_accounts statistics cacheData set error"));
                globals.set("cacheData", cacheData);
                io.emit("statistics", cacheData.statistics);
            } catch {}
        },
        null,
        true
    );

    new cron.CronJob(
        "*/10 * * * * *",
        async function () {
            try {
                const global = await BlockchainApiManager.getTableRows<{ total_ram_bytes_reserved: number | string; max_transaction_cpu_usage: number | string }>({
                    code: "eosio",
                    scope: "eosio",
                    table: "global",
                }).catch((err) => {
                    logger.warn({ err }, "global getTableRows error");
                });
                const total_ram =
                        global && global.rows ? global.rows[0].total_ram_bytes_reserved : 0;
                const cpu_limit =
                        global && global.rows ? global.rows[0].max_transaction_cpu_usage : 0;

                const cacheData = globals.get("cacheData");
                cacheData.statistics = {
                    ...cacheData.statistics,
                    total_ram: total_ram,
                    cpu_limit: cpu_limit,
                };

                cacheStorage
                    .setItem("cacheData", cacheData)
                    .catch((err) => logger.error({ err }, "global statistics cacheData set error"));
                globals.set("cacheData", cacheData);
                io.emit("statistics", cacheData.statistics);
            } catch {}
        },
        null,
        true
    );

    // schedule.scheduleJob("*/1 * * * *", async function () {
    //   const total_transactions = Math.random() * 10000000;
    //   const cacheData = globals.get("cacheData");
    //   cacheData.statistics = {
    //     ...cacheData.statistics,
    //     total_transactions: total_transactions,
    //   };

    //   cacheStorage.setItem("cacheData", cacheData);
    //   io.emit("statistics", cacheData.statistics);
    // });

    const producersCronJob = new cron.CronJob(
        "*/45 * * * *",
        async function () {
            try {
                const producerData = await producerHelper.generateProducersRank();
                const cacheData = globals.get("cacheData");

                // Store both the producer list and metadata
                cacheData.producers = producerData.producers;
                cacheData.producer_metadata = {
                    active_producer_count: producerData.active_producer_count,
                    num_standby_slots: producerData.num_standby_slots,
                    weighted_voting_enabled: producerData.weighted_voting_enabled,
                    guilds_contract: producerData.guilds_contract,
                    bp_score_scaling_factor: producerData.bp_score_scaling_factor,
                };

                cacheStorage
                    .setItem("cacheData", cacheData)
                    .catch((err) => logger.error({ err }, "producers cacheData set error"));
                globals.set("cacheData", cacheData);
            } catch (error) {
                logger.error({ err: error }, "producers cron error");
            }
        },
        null,
        true
    );

    const proxiesCronJob = new cron.CronJob(
        "*/30 * * * *",
        async function () {
            try {
                const proxies = await proxyHelper.generateProxiesRank();
                const cacheData = globals.get("cacheData");
                cacheData.proxies = proxies;

                cacheStorage
                    .setItem("cacheData", cacheData)
                    .catch((err) => logger.error({ err }, "proxies cacheData set error"));
                globals.set("cacheData", cacheData);
            } catch {}
        },
        null,
        true
    );

    //Only mainnet crons
    let tokensCronJob;
    if (config.network_type === "mainnet") {
        tokensCronJob = new cron.CronJob(
                "0 */6 * * *",
                async function () {
                    try {
                        const tokens = await tokenHelper.generateTokensRank();
                        const cacheData = globals.get("cacheData");
                        cacheData.tokens = tokens;

                        cacheStorage
                            .setItem("cacheData", cacheData)
                            .catch((err) => logger.error({ err }, "tokens cacheData set error"));
                        globals.set("cacheData", cacheData);
                    } catch {}
                },
                null,
                true
                );
    }

    let refreshingAtomicTransfers = false;
    const atomicassetsTransfersCountCronJob = new cron.CronJob(
        "0 */1 * * *",
        async function () {
            if (refreshingAtomicTransfers) return;
            refreshingAtomicTransfers = true;

            try {
                const refreshedAt = Date.now();
                const result = await BlockchainApiManager.getAtomicAssetsTransfersCount({
                    after: refreshedAt - 24 * HOUR_MS,
                });
                if (result?.data == null) throw new Error("Missing AtomicAssets transfer count");

                const cacheData = globals.get("cacheData");
                cacheData.statistics = {
                    ...cacheData.statistics,
                    atomicassets: {
                        ...cacheData.statistics.atomicassets,
                        transfers_24h: result.data,
                        transfers_24h_updated_at: refreshedAt,
                    },
                };
                cacheStorage
                    .setItem("cacheData", cacheData)
                    .catch((err) => logger.error({ err }, "atomicassets transfers statistics cacheData set error"));
                globals.set("cacheData", cacheData);
                io.emit("statistics", cacheData.statistics);
            } catch (err) {
                logger.warn({ err }, "getAtomicAssetsTransfersCount error");
            } finally {
                refreshingAtomicTransfers = false;
            }
        },
        null,
        true,
    );

    const atomicassetsCountCronJob = new cron.CronJob(
        "0 */2 * * *",
        async function () {
            try {
                const cacheDataTmp = globals.get("cacheData");
                const atomicassetsCount = await BlockchainApiManager.getAtomicAssetsCount({
                    after: cacheDataTmp.statistics && cacheDataTmp.statistics.atomicassets.assets_count_timestamp ? cacheDataTmp.statistics.atomicassets.assets_count_timestamp : config.data.atomicassets.assets_count_timestamp
                }).catch((err) => {
                    logger.warn({ err }, "getAtomicAssetsCount error");
                });


                const cacheData = globals.get("cacheData");
                cacheData.statistics = {
                    ...cacheData.statistics,
                    atomicassets: {
                        ...cacheData.statistics.atomicassets,
                        assets_count: atomicassetsCount ? (Number(cacheData.statistics.atomicassets.assets_count || config.data.atomicassets.assets_count) + Number(atomicassetsCount.data)) : cacheData.statistics.atomicassets.assets_count,
                        assets_count_timestamp: atomicassetsCount ? atomicassetsCount.query_time : cacheData.statistics.atomicassets.assets_count_timestamp
                    }

                };

                cacheStorage
                    .setItem("cacheData", cacheData)
                    .catch((err) => logger.error({ err }, "atomicassets statistics cacheData set error"));
                globals.set("cacheData", cacheData);
                io.emit("statistics", cacheData.statistics);
            } catch (error) {
                logger.error({ err: error }, "AtomicAssets count refresh failed");
            }
        },
        null,
        true
    );

    const blocksCronJob = new cron.CronJob(
            "*/2 * * * * *",
            blocksJob,
            null,
            false
            );

    const topDappsCronJob = new cron.CronJob(
            "* * * * * *",
            function () {
                const topDapps = globals.get("topDapps") || [];
                io.emit("topDapps", topDapps);
            },
            null,
            false
            );

    const topPerSecondDappsCronJob = new cron.CronJob(
            "* * * * * *",
            function () {
                const topPerSecondDapps = globals.get("topPerSecondDapps") || {};

                const timestamp = moment()
                        .utc()
                        .subtract(15, "seconds")
                        .format("YYYY-MM-DDTHH:mm:ss");

                io.emit("topPerSecondDapps", {
                    timestamp: timestamp,
                    data: topPerSecondDapps[timestamp] || [],
                });
            },
            null,
            false
            );

    const txsPerSecondCronJob = new cron.CronJob(
            "* * * * * *",
            function () {
                const txsPerSecond = globals.get("txsPerSecond") || {};

                const timestamp = moment()
                        .utc()
                        .subtract(5, "seconds")
                        .format("YYYY-MM-DDTHH:mm:ss");

                if (txsPerSecond[timestamp]) {
                    io.emit("txsPerSecond", {
                        timestamp: timestamp,
                        data: txsPerSecond[timestamp],
                    });
                }
            },
            null,
            false
            );

    //Set all cronJobs
    cronJobs = [
        chainInfoCronJob,
        blocksCronJob,
        topDappsCronJob,
        topPerSecondDappsCronJob,
        txsPerSecondCronJob,
    ];

    //Run important cron jobs immediately on startup if cache is empty
    (async () => {
        try {
            const cacheData = globals.get("cacheData");

            if (cacheData.statistics.total_accounts === 0) {
                totalAccountsCountCronJob.fireOnTick();
            }

            if (cacheData.statistics.atomicassets.assets_count === 0) {
                atomicassetsCountCronJob.fireOnTick();
            }

            const transfersUpdatedAt = cacheData.statistics.atomicassets.transfers_24h_updated_at ?? 0;
            if (Date.now() - transfersUpdatedAt >= HOUR_MS) {
                atomicassetsTransfersCountCronJob.fireOnTick();
            }

            if (!cacheData.statistics.market_data) {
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
                if (!cacheData.tokens || cacheData.tokens.length === 0) {
                    tokensCronJob.fireOnTick();
                }
            }
        } catch {}
    })();
};

const startRealtimeCronJobs = () => {
    cronJobs.forEach((job) => job.start());
};

const stopRealtimeCronJobs = () => {
    cronJobs.forEach((job) => job.stop());
};

export default {
    createCronJobs,
    startRealtimeCronJobs,
    stopRealtimeCronJobs,
};
