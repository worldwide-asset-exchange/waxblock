import app from "./app.js";
import config from "./config/config.js";
import logger from "./config/logger.js";
import socket from "./socket/index.js";
import crons from "./crons/index.js";
import storage from "node-persist";
import { state } from "./state.js";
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

  state.cacheData = { ...state.cacheData, ...cacheData };

  const io = socket.createServer(app.server);
  app.addHook("preClose", (done) => {
    io.engine.close();
    done();
  });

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
  if (!closing) crons.createCronJobs(io, cacheStorage);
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
