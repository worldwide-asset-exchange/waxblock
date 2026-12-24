import { STATUS_CODES } from "node:http";

import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";

import config from "../config/config.js";
import ApiError from "../utils/ApiError.js";

export default function errorHandler(
  error: FastifyError | ApiError,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const operational = error instanceof ApiError && error.isOperational;
  const hideDetails = config.env === "production" && !operational;
  const statusCode = hideDetails ? 500 : (error.statusCode ?? 500);
  const message =
    (hideDetails ? STATUS_CODES[500] : error.message) ||
    STATUS_CODES[statusCode];

  if (!operational || config.env === "development") {
    request.log.error({ err: error }, "API handler error");
  }

  return reply.code(statusCode).send({
    code: statusCode,
    message,
    ...(config.env === "development" && { stack: error.stack }),
  });
}
