import app = require("./app");
import config = require("./config/config");
import logger = require("./config/logger");
import http = require("http");
import socket = require("./socket");
import crons = require("./crons");
import globals = require("node-global-storage");
import storage = require("node-persist");
import type { CacheData } from "./types/state";

let server: http.Server | undefined;
const cacheStorage = storage.create({ dir: `${config.cache_dir}/${config.network_type}`, ttl: false, forgiveParseErrors: true });
(async () => {
  await cacheStorage.init().catch(() => undefined);
  const cacheData: Partial<CacheData> | undefined = await cacheStorage
    .getItem("cacheData")
    .catch((err) => { console.log('cacheData get error', err); return undefined; });

  globals.set("cacheData", {
    ...{
      statistics: {
        token_price: 0,
        market_data: null,
        total_accounts: 0,
        total_accounts_change: 0,
        total_transactions: 0,
        daily_active_users: 0,
        total_ram: 0,
        cpu_limit: 0,
        atomicassets:{
            assets_count: 0,
            assets_count_timestamp: null,
            transfers_24h: 0
        }
      },
      producers: [],
      producer_metadata: {
        active_producer_count: 21,
        num_standby_slots: 0,
        weighted_voting_enabled: false,
        guilds_contract: "guilds.oig",
        bp_score_scaling_factor: 1000,
      },
      proxies: [],
      tokens: []
    },
    ...cacheData,
  });


  server = http.createServer(app);
  server.listen(config.port, function () {
    logger.info(`Express App and Socket Listening to port ${config.port}`);

    crons.createCronJobs();
  });

  const io = socket.createServer(server);

  //Set Globals
  globals.set("server", server, { protected: true });
  globals.set("io", io, { protected: true });
  globals.set("cacheStorage", cacheStorage);
})();

const exitHandler = () => {
  if (server) {
    server.close(() => {
      logger.info("Server closed");
      process.exit(1);
    });
  } else {
    process.exit(1);
  }
};

const unexpectedErrorHandler = (error: unknown) => {
  console.log('unexpectedErrorHandler',error)
  logger.error(error);
  exitHandler();
};

process.on("uncaughtException", unexpectedErrorHandler);
process.on("unhandledRejection", unexpectedErrorHandler);

process.on("SIGTERM", () => {
  logger.info("SIGTERM received");
  if (server) {
    server.close();
  }
});
