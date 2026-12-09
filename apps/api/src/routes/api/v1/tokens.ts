import type { FastifyInstance } from "fastify";
import BlockchainApiManager from "../../../services/blockchainApiManager.js";
import logger from "../../../config/logger.js";
import globals from "node-global-storage";

// Antelope names use four bits for the optional 13th character.
const holderTokenKey =
  /^([A-Z]{1,7})-[a-z0-9]+-((?!\.+$)[a-z1-5.]{1,12}[a-j1-5.]?)$/;

type HolderRoute = { Params: { key?: string } };
const invalidHolderToken = { message: "Invalid token key" };

export default function tokensRoutes(app: FastifyInstance) {
  app.get("/tokens", (_request, reply) =>
    reply.send(globals.get("cacheData").tokens),
  );

  app.get("/tokens/stats", (_request, reply) => {
    const cacheData = globals.get("cacheData");
    const marketData = cacheData.statistics.market_data;
    const tokens = cacheData.tokens;

    const stats = {
      token_price_usd: marketData ? marketData.current_price.usd : 0,
      market_cap_usd: marketData ? marketData.market_cap.usd : 0,
      tokens_market_cap_usd: 0,
      token_tokens_market_cap_usd: 0,
    };

    stats.tokens_market_cap_usd = tokens.reduce(function (
      totalMarketCap,
      token,
    ) {
      return totalMarketCap + token.marketdata.marketcap_usd;
    }, 0);

    stats.token_tokens_market_cap_usd =
      stats.market_cap_usd + stats.tokens_market_cap_usd;

    return reply.send(stats);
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
      logger.warn({ err }, "Failed to load top holders");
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
    const cacheData = globals.get("cacheData");
    const token = cacheData.tokens.find(
      (token) => token.key === request.params.key,
    );
    return reply.send(token);
  });
}
