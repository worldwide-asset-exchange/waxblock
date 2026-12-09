import type { FastifyInstance } from "fastify";
import globals from "node-global-storage";

export default function proxies(app: FastifyInstance) {
  app.get("/proxies", (_request, reply) =>
    reply.send(globals.get("cacheData").proxies),
  );
}
