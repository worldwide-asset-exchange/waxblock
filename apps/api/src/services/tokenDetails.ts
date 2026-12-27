import config from "../config/config.js";
import type { Token } from "../helpers/token.js";
import { logger } from "../server.js";
import { state } from "../state.js";
import { getHolders, getMarkets } from "./alcor.js";
import BlockchainApiManager from "./blockchainApiManager.js";

export async function tokenDetails(token?: Token) {
  if (
    !token ||
    token.has_markets === undefined ||
    config.network_type !== "mainnet"
  )
    return token;
  if (!token.has_markets) return { ...token, pairs: [], pools: [] };
  try {
    return { ...token, ...(await getMarkets(token.symbol, token.account)) };
  } catch (err) {
    logger.warn({ err, key: token.key }, "Token markets unavailable");
    return token;
  }
}

function canUseAlcor(key: string) {
  return config.network_type === "mainnet" && key.split("-")[1] === "wax";
}

export async function topHolders(key: string, account: string, symbol: string) {
  try {
    const rows = await BlockchainApiManager.getTokenTopHolders(account, symbol);
    if (
      !Array.isArray(rows) ||
      !rows.every(
        (row) =>
          Array.isArray(row) &&
          typeof row[0] === "string" &&
          row[0] &&
          (typeof row[1] === "number"
            ? Number.isFinite(row[1]) && row[1] >= 0
            : typeof row[1] === "string" && /^\d+(\.\d+)?$/.test(row[1])),
      )
    )
      throw new Error("Invalid LightAPI holders");
    return rows;
  } catch (err) {
    if (!canUseAlcor(key)) throw err;
    const { holders } = await getHolders(symbol, account, 500);
    return holders.map((row) => [row.account, row.amount]);
  }
}

export async function holderCount(
  key: string,
  account: string,
  symbol: string,
) {
  try {
    const count = await BlockchainApiManager.getTokenHoldersCount(
      account,
      symbol,
    );
    if (
      (typeof count !== "number" && typeof count !== "string") ||
      !/^\d+$/.test(String(count)) ||
      !Number.isSafeInteger(Number(count))
    )
      throw new Error("Invalid LightAPI holder count");
    return Number(count);
  } catch (err) {
    if (!canUseAlcor(key)) throw err;
    const cached = state.cacheData.tokens.find(
      (token) => token.key === key,
    )?.holders_count;
    return cached ?? (await getHolders(symbol, account, 1)).stats.count;
  }
}
