import { pino } from "pino";
import config from "./config.js";

const prettyLogs =
  config.env === "development" ||
  (!process.env.NODE_ENV && process.env.npm_lifecycle_event === "dev");

const destination = prettyLogs
  ? (await import("pino-pretty")).default({ sync: true })
  : pino.destination({ sync: true });

export default pino({ level: "warn" }, destination);

