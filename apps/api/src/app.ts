import { createHash } from "node:crypto";
import cors from "@fastify/cors";
import fastify, { LogController } from "fastify";
import config from "./config/config.js";
import logger from "./config/logger.js";
import errorHandler from "./middlewares/error.js";
import routes from "./routes/api/v1/index.js";
import ApiError from "./utils/ApiError.js";

const app = fastify({
  loggerInstance: logger,
  logController: new LogController({ disableRequestLogging: true }),
  routerOptions: {
    caseSensitive: false,
    ignoreTrailingSlash: true,
    maxParamLength: Number.MAX_SAFE_INTEGER,
  },
});

app.register(cors, {
  methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
  strictPreflight: false,
});

app.addHook("onSend", (request, reply, payload, done) => {
  if (typeof payload === "string") {
    // Keep existing validators usable during a rolling deployment.
    const length = Buffer.byteLength(payload).toString(16);
    const hash = createHash("sha1")
      .update(payload)
      .digest("base64")
      .slice(0, 27);
    const etag = `"${length}-${hash}"`;
    reply.header("etag", `W/${etag}`);

    const validators = request.headers["if-none-match"]?.split(",");
    if (
      reply.statusCode === 200 &&
      (request.method === "GET" || request.method === "HEAD") &&
      !/(?:^|[\s,])no-cache(?:$|[\s,])/i.test(
        request.headers["cache-control"] ?? "",
      ) &&
      validators?.some((value) =>
        ["*", etag, `W/${etag}`].includes(value.trim()),
      )
    ) {
      reply.code(304).removeHeader("content-type");
      return done(null, null);
    }
  }
  done();
});

app.addHook("onResponse", (request, reply, done) => {
  if (reply.statusCode >= 400) {
    request.log.error(
      {
        method: request.method,
        url: request.url,
        statusCode: reply.statusCode,
        responseTime: reply.elapsedTime,
        ...(config.env === "production" && { ip: request.ip }),
      },
      "API request failed",
    );
  }
  done();
});

app.setErrorHandler(errorHandler);
app.setNotFoundHandler(() => {
  throw new ApiError(404, "Not found");
});
app.register(routes, { prefix: "/api/v1" });

export default app;
