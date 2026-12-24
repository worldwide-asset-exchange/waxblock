import storage from "node-persist";

import app from "./app.js";
import { startCachePersistence } from "./cachePersistence.js";
import config from "./config/config.js";
import crons from "./crons/index.js";
import { drainLogs } from "./server.js";
import socket from "./socket/index.js";
import { state } from "./state.js";
import type { CacheData } from "./types/state.js";

const cacheStorage = storage.create({
  dir: `${config.cache_dir}/${config.network_type}`,
  ttl: false,
  forgiveParseErrors: true,
});
let closing = false;
let cachePersistence: ReturnType<typeof startCachePersistence> | undefined;

async function start() {
  await cacheStorage.init().catch(() => undefined);
  const cacheData: Partial<CacheData> | undefined = await cacheStorage
    .getItem("cacheData")
    .catch((err) => {
      app.log.warn({ err }, "cacheData get error");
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
  if (!closing) {
    crons.createCronJobs(io);
    cachePersistence = startCachePersistence(cacheStorage);
  }
}

const exitHandler = async (exitCode: number) => {
  if (closing) return;
  closing = true;
  const pendingCacheWrite = cachePersistence?.stop();
  const pendingRefreshes = crons.stopCronJobs();
  const pendingWork = Promise.all([pendingCacheWrite, pendingRefreshes]);
  const finalCacheWrite =
    exitCode === 0
      ? pendingWork.then(() => cachePersistence?.flush())
      : pendingWork;
  try {
    await app.close();
  } catch (err) {
    app.log.error({ err }, "Failed to close the API server");
    exitCode = 1;
  }
  await finalCacheWrite;
  await drainLogs();
  process.exit(exitCode);
};

const unexpectedErrorHandler = (error: unknown) => {
  app.log.error({ err: error }, "Unexpected API error");
  void exitHandler(1);
};

process.on("uncaughtException", unexpectedErrorHandler);
process.on("unhandledRejection", unexpectedErrorHandler);

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => void exitHandler(0));
}

void start().catch(unexpectedErrorHandler);
