import type { FastifyInstance } from "fastify";

import { state } from "../../../state.js";

export default function proxies(app: FastifyInstance) {
  app.get("/proxies", (_request, reply) => reply.send(state.cacheData.proxies));
}
