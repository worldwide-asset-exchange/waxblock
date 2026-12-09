import morgan from "morgan";
import type { Request, Response } from "express";
import config from "./config.js";
import logger from "./logger.js";

morgan.token<Request, Response>(
  "message",
  (req, res) => res.locals.errorMessage || "",
);

const getIpFormat = () =>
  config.env === "production" ? ":remote-addr - " : "";
const errorResponseFormat = `${getIpFormat()}:method :url :status - :response-time ms - message: :message`;

export default morgan(errorResponseFormat, {
  skip: (req, res) => res.statusCode < 400,
  stream: { write: (message) => logger.error(message.trim()) },
});
