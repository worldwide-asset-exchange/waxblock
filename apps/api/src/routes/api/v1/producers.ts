import type { FastifyInstance } from "fastify";
import globals from "node-global-storage";

export default function producers(app: FastifyInstance) {
  app.get("/producers", (_request, reply) => {
    const cacheData = globals.get("cacheData");
    return reply.send({
      producers: cacheData?.producers || [],
      metadata: cacheData?.producer_metadata || {
        active_producer_count: 21,
        num_standby_slots: 0,
        weighted_voting_enabled: false,
        guilds_contract: "guilds.oig",
        bp_score_scaling_factor: 1000,
      },
    });
  });
}
