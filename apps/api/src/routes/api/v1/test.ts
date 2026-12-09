import type { FastifyInstance } from "fastify";
import globals from "node-global-storage";

export default function test(app: FastifyInstance) {
  app.get("/test", (_request, reply) => reply.send({ status: "ok" }));
  app.get("/cache", (_request, reply) => reply.send(globals.get("cacheData")));
}
