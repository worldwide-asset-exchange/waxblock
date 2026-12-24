import type { LocalStorage } from "node-persist";

import { logger } from "./server.js";
import { state } from "./state.js";

const CACHE_FLUSH_INTERVAL_MS = 10 * 60 * 1000;

export function startCachePersistence(storage: Pick<LocalStorage, "setItem">) {
  let pending: Promise<void> | undefined;

  const flush = () => {
    pending ??= Promise.resolve()
      .then(() => storage.setItem("cacheData", state.cacheData))
      .then(() => undefined)
      .catch((err) => logger.error({ err }, "Failed to persist API cache"))
      .finally(() => {
        pending = undefined;
      });
    return pending;
  };

  const timer = setInterval(
    () => void flush(),
    CACHE_FLUSH_INTERVAL_MS,
  ).unref();

  return {
    flush,
    stop() {
      clearInterval(timer);
      return pending;
    },
  };
}
