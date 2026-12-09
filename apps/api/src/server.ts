import { writeSync } from "node:fs";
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

const destinations = {
  1: pretty?.default({ destination: 1, sync: true }),
  2: pretty?.default({ destination: 2, sync: true }),
};

export const server = fastify({
  logger: {
    level: "warn",
    stream: {
      write(message) {
        const { level } = JSON.parse(message) as { level: number };
        const fd = level >= 50 ? 2 : 1;
        const destination = destinations[fd];
        if (destination) destination.write(message);
        else writeSync(fd, message);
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
