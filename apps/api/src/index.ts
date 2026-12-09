import app from "./app.js";
import config from "./config/config.js";
import logger from "./config/logger.js";
import socket from "./socket/index.js";
import crons from "./crons/index.js";
import globals from "node-global-storage";
import storage from "node-persist";
import type { CacheData } from "./types/state.js";

const cacheStorage = storage.create({
  dir: `${config.cache_dir}/${config.network_type}`,
  ttl: false,
  forgiveParseErrors: true,
});
let closing = false;

async function start() {
  await cacheStorage.init().catch(() => undefined);
  const cacheData: Partial<CacheData> | undefined = await cacheStorage
    .getItem("cacheData")
    .catch((err) => {
      logger.warn({ err }, "cacheData get error");
      return undefined;
    });
  if (closing) return;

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
        atomicassets: {
          assets_count: 0,
          assets_count_timestamp: null,
          transfers_24h: 0,
        },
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
      tokens: [],
    },
    ...cacheData,
  });

  const io = socket.createServer(app.server);
  app.addHook("preClose", (done) => {
    io.engine.close();
    done();
  });

  //Set Globals
  globals.set("server", app.server, { protected: true });
  globals.set("io", io, { protected: true });
  globals.set("cacheStorage", cacheStorage);

  const port = Number(config.port);
  try {
    await app.listen({ port, host: "::" });
  } catch (error) {
    if (
      !["EAFNOSUPPORT", "EADDRNOTAVAIL"].includes(
        (error as NodeJS.ErrnoException).code ?? "",
      )
    ) {
      throw error;
    }
    await app.listen({ port, host: "0.0.0.0" });
  }
  if (!closing) crons.createCronJobs();
}

const exitHandler = async (exitCode: number) => {
  if (closing) return;
  closing = true;
  try {
    await app.close();
  } catch (err) {
    logger.error({ err }, "Failed to close the API server");
    exitCode = 1;
  }
  process.exit(exitCode);
};

const unexpectedErrorHandler = (error: unknown) => {
  logger.error({ err: error }, "Unexpected API error");
  void exitHandler(1);
};

process.on("uncaughtException", unexpectedErrorHandler);
process.on("unhandledRejection", unexpectedErrorHandler);

process.once("SIGTERM", () => void exitHandler(0));

void start().catch(unexpectedErrorHandler);
