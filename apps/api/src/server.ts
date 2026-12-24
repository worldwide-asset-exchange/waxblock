import fastify, { LogController } from "fastify";

import config from "./config/config.js";

const prettyLogs =
  config.env === "development" ||
  (!process.env.NODE_ENV && process.env.npm_lifecycle_event === "dev");

const pretty = prettyLogs
  ? await import("pino-pretty").catch((err: NodeJS.ErrnoException) => {
      if (err.code !== "ERR_MODULE_NOT_FOUND") throw err;
    })
  : undefined;

const stdout =
  pretty?.default({ destination: 1, sync: true }) ?? process.stdout;
const stderr =
  pretty?.default({ destination: 2, sync: true }) ?? process.stderr;

export const server = fastify({
  logger: {
    level: "warn",
    stream: {
      write(message) {
        const { level } = JSON.parse(message) as { level: number };
        const destination = level >= 50 ? stderr : stdout;
        destination.write(message);
      },
    },
  },
  logController: new LogController({ disableRequestLogging: true }),
  routerOptions: {
    caseSensitive: false,
    ignoreTrailingSlash: true,
    maxParamLength: Number.MAX_SAFE_INTEGER,
  },
});

export const logger = server.log;

export async function drainLogs() {
  // Give queued pipe writes time to finish before an explicit process exit.
  let timeout: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      Promise.all(
        [process.stdout, process.stderr].map(
          (stream) =>
            new Promise<void>((resolve) => stream.write("", () => resolve())),
        ),
      ),
      new Promise<void>((resolve) => {
        timeout = setTimeout(resolve, 1_000);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}
