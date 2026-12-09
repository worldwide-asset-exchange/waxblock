import { pino } from "pino";
import config from "./config.js";

const prettyLogs =
  config.env === "development" ||
  (!process.env.NODE_ENV && process.env.npm_lifecycle_event === "dev");

const pretty = prettyLogs
  ? await import("pino-pretty").catch((err: NodeJS.ErrnoException) => {
      if (err.code !== "ERR_MODULE_NOT_FOUND") throw err;
    })
  : undefined;

const streams = [
  { level: "warn", fd: 1 },
  { level: "error", fd: 2 },
] as const;

const destination = pino.multistream(
  streams.map(({ level, fd }) => ({
    level,
    stream: pretty
      ? pretty.default({ destination: fd, sync: true })
      : pino.destination({ dest: fd, sync: true }),
  })),
  { dedupe: true },
);

export default pino({ level: "warn" }, destination);
