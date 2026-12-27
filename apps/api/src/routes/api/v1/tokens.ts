import type { FastifyInstance } from "fastify";

import tokenHelper from "../../../helpers/token.js";
import BlockchainApiManager from "../../../services/blockchainApiManager.js";
import { state } from "../../../state.js";

// Antelope names use four bits for the optional 13th character.
const holderTokenKey =
  /^([A-Z]{1,7})-[a-z0-9]+-((?!\.+$)[a-z1-5.]{1,12}[a-j1-5.]?)$/;

type HolderRoute = { Params: { key?: string } };
const invalidHolderToken = { message: "Invalid token key" };

export default function tokensRoutes(app: FastifyInstance) {
  app.get("/tokens", (_request, reply) => reply.send(state.cacheData.tokens));

  app.get("/tokens/stats", (_request, reply) => {
    const { tokens, statistics } = state.cacheData;
    return reply.send(tokenHelper.tokenStats(tokens, statistics.market_data));
  });

  app.get<HolderRoute>("/tokens/topHolders/:key?", async (request, reply) => {
    const token = holderTokenKey.exec(request.params.key ?? "");
    if (!token) return reply.code(400).send(invalidHolderToken);

    const [, symbol, account] = token;
    try {
      const topHolders = await BlockchainApiManager.getTokenTopHolders(
        account,
        symbol,
      );
      return reply.type("application/json").send(JSON.stringify(topHolders));
    } catch (err) {
      request.log.warn({ err }, "Failed to load top holders");
      return reply.code(500).send([]);
    }
  });

  app.get<HolderRoute>("/tokens/holdersCount/:key?", async (request, reply) => {
    const token = holderTokenKey.exec(request.params.key ?? "");
    if (!token) return reply.code(400).send(invalidHolderToken);

    const [, symbol, account] = token;
    try {
      const holdersCount = await BlockchainApiManager.getTokenHoldersCount(
        account,
        symbol,
      );
      return reply.type("application/json").send(JSON.stringify(holdersCount));
    } catch {
      return reply.code(500).send(0);
    }
  });

  app.get<{ Params: { key: string } }>("/tokens/:key", (request, reply) => {
    const { cacheData } = state;
    const token = cacheData.tokens.find(
      (token) => token.key === request.params.key,
    );
    return reply.send(token);
  });
}
