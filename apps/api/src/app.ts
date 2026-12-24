import { createHash } from "node:crypto";

import cors from "@fastify/cors";

import config from "./config/config.js";
import errorHandler from "./middlewares/error.js";
import routes from "./routes/api/v1/index.js";
import { server as app } from "./server.js";
import ApiError from "./utils/ApiError.js";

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
      // Fastify removes the payload in its own HEAD hook.
      return request.method === "HEAD" ? done() : done(null, null);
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
