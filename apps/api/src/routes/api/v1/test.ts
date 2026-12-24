import type { FastifyInstance } from "fastify";

import { state } from "../../../state.js";

export default function test(app: FastifyInstance) {
  app.get("/test", (_request, reply) => reply.send({ status: "ok" }));
  app.get("/cache", (_request, reply) => reply.send(state.cacheData));
}
