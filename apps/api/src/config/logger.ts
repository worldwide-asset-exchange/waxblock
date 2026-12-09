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

const destination = pretty
  ? pretty.default({ sync: true })
  : pino.multistream(
      [
        { level: "warn", stream: pino.destination({ dest: 1, sync: true }) },
        { level: "error", stream: pino.destination({ dest: 2, sync: true }) },
      ],
      { dedupe: true },
    );

export default pino({ level: "warn" }, destination);
