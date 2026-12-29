import { logger } from "../server.js";
import { getAnalytics, nonnegative, validToken } from "../services/alcor.js";
import BlockchainApiManager from "../services/blockchainApiManager.js";
import FetchManager from "../services/fetchManager.js";
import type { CacheData } from "../types/state.js";

interface MarketData {
  ath?: { usd: number };
  atl?: { usd: number };
  current_price: { usd: number };
  market_cap: { usd: number };
  fully_diluted_valuation: { usd: number };
  price_change_percentage_24h: number;
}

const waxKey = "WAX-wax-eosio.token";
const registries = {
  waxfp: "https://api.waxfp.com/v1/tokens/_list",
  eosCafe:
    "https://raw.githubusercontent.com/eoscafe/eos-airdrops/master/tokens.json",
};

interface RegistryEntry {
  chain?: string;
  account?: string;
  contract?: string;
  symbol: string;
  name?: string;
  logo?: string;
}

type Metadata = { name?: string; logo?: string };
export type Catalog = Partial<
  Record<
    keyof typeof registries,
    {
      updated: number;
      entries: Record<string, Metadata>;
    }
  >
>;

export interface Token {
  chain: string;
  account: string;
  symbol: string;
  key: string;
  metadata: { name: string; logo: string | null };
  supply: {
    circulating: number | null;
    max: number | null;
    precision: number | null;
  };
  marketdata: {
    price: number | null;
    price_usd: number | null;
    indicative_price_usd: number | null;
    price_reliable: boolean;
    marketcap_usd: number | null;
    volume_24hr: number | null;
    volume_24hr_usd: number | null;
    change_24hr: number | null;
    tvl_usd: number | null;
  };
  trusted: boolean;
  scam: boolean;
  holders_count: number | null;
  has_markets: boolean;
  rank?: number;
}

const getMarketData = async (): Promise<MarketData | null> => {
  const url =
    "https://api.coingecko.com/api/v3/coins/wax?tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false";
  const response = await FetchManager.get<{ market_data?: MarketData }>(
    url,
  ).catch(() => undefined);
  const data = response?.market_data;
  if (
    !data ||
    !nonnegative(data.current_price?.usd) ||
    !nonnegative(data.market_cap?.usd)
  )
    return null;
  const high = nonnegative(data.ath?.usd);
  const low = nonnegative(data.atl?.usd);
  return {
    ...(low && high && low <= high
      ? { ath: { usd: high }, atl: { usd: low } }
      : {}),
    current_price: { usd: data.current_price.usd },
    market_cap: { usd: data.market_cap.usd },
    fully_diluted_valuation: { usd: data.fully_diluted_valuation?.usd },
    price_change_percentage_24h: data.price_change_percentage_24h,
  };
};

function tokenStats(tokens: Token[], marketData: MarketData | null) {
  const wax = tokens.find((token) => token.key === waxKey)?.marketdata;
  // The current listing already reconciles CoinGecko with Alcor. Older
  // snapshots rely on the independently refreshed CoinGecko statistics.
  const gecko = wax?.price_reliable ? null : marketData;
  const waxCap = gecko?.market_cap?.usd || wax?.marketcap_usd || 0;
  const otherCap = tokens.reduce((total, token) => {
    if (
      token.key === waxKey ||
      token.scam ||
      token.marketdata?.price_reliable === false
    )
      return total;
    return total + (nonnegative(token.marketdata?.marketcap_usd) ?? 0);
  }, 0);
  return {
    token_price_usd: gecko?.current_price?.usd || wax?.price_usd || 0,
    market_cap_usd: waxCap,
    tokens_market_cap_usd: otherCap,
    token_tokens_market_cap_usd: waxCap + otherCap,
  };
}

async function refreshMetadata(catalog: Catalog, source: keyof Catalog) {
  const cached = catalog[source];
  const updated = Date.now();
  if (cached && updated - cached.updated < 15 * 60_000) return;
  try {
    const data = await FetchManager.get<RegistryEntry[]>(registries[source]);
    const entries: Record<string, Metadata> = {};
    for (const row of data) {
      if (source === "eosCafe" && row.chain !== "wax") continue;
      const account = source === "waxfp" ? row.contract : row.account;
      if (!account || !validToken(row.symbol, account)) continue;
      entries[`${row.symbol}-wax-${account}`] = {
        name: typeof row.name === "string" ? row.name.trim() : undefined,
        logo: typeof row.logo === "string" ? row.logo.trim() : undefined,
      };
    }
    if (!Object.keys(entries).length) throw new Error("Empty token registry");
    catalog[source] = { updated, entries };
  } catch (err) {
    logger.warn({ err, source }, "Token registry refresh failed");
  }
}

function rank(tokens: Token[]) {
  for (const { key, supply, marketdata } of tokens) {
    if (key === waxKey) continue;
    marketdata.marketcap_usd =
      supply.circulating !== null && marketdata.price_usd
        ? nonnegative(supply.circulating * marketdata.price_usd)
        : null;
  }
  tokens.sort(
    (a, b) =>
      (b.marketdata.marketcap_usd ?? -1) - (a.marketdata.marketcap_usd ?? -1) ||
      a.key.localeCompare(b.key),
  );
  tokens.forEach((token, index) => {
    token.rank = index + 1;
  });
  return tokens;
}

async function refreshTokens(cache: CacheData) {
  const catalog = (cache.tokenCatalog ??= {});
  const [analytics] = await Promise.all([
    getAnalytics().catch((err) => {
      logger.warn({ err }, "Alcor token refresh failed");
      return null;
    }),
    refreshMetadata(catalog, "waxfp"),
    refreshMetadata(catalog, "eosCafe"),
  ]);
  const previous = new Map(cache.tokens?.map((token) => [token.key, token]));
  if (!analytics && previous.size) return false;
  const waxfp = catalog.waxfp?.entries ?? {};
  const eosCafe = catalog.eosCafe?.entries ?? {};
  if (!analytics && !catalog.waxfp && !catalog.eosCafe)
    throw new Error("No token sources available");
  const keys = new Set([
    waxKey,
    ...(analytics?.keys() ?? []),
    ...Object.keys(waxfp),
    ...Object.keys(eosCafe),
  ]);
  if (cache.supplyRefreshAt) {
    for (const key of Object.keys(cache.supplyRefreshAt))
      if (!keys.has(key)) delete cache.supplyRefreshAt[key];
  }
  const wax = analytics?.get(waxKey);
  const alcorWax =
    wax?.price_reliable && !wax.scam ? nonnegative(wax.price_usd) : null;
  const gecko =
    alcorWax && Date.now() - (cache.marketDataUpdatedAt ?? 0) >= 3_600_000
      ? null
      : cache.statistics.market_data;
  const waxUsd = nonnegative(gecko?.current_price?.usd) || alcorWax || null;
  const waxRate = alcorWax || waxUsd;

  const tokens: Token[] = [];
  for (const key of keys) {
    const [symbol, chain, account] = key.split("-");
    const system = key === waxKey;
    const row = analytics?.get(key);
    const price = system ? waxUsd : nonnegative(row?.price_usd) || null;
    const reliable = system
      ? !!waxUsd
      : !!price && !!row?.price_reliable && !row.scam;
    const change =
      system && waxUsd && gecko?.current_price?.usd
        ? gecko.price_change_percentage_24h
        : row?.change_24h;
    const supply = previous.get(key)?.supply;
    tokens.push({
      key,
      symbol,
      account,
      chain,
      metadata: {
        name: waxfp[key]?.name || eosCafe[key]?.name || symbol,
        logo: waxfp[key]?.logo || eosCafe[key]?.logo || null,
      },
      supply: {
        circulating: supply?.circulating ?? null,
        max: supply?.max ?? null,
        precision: supply?.precision ?? row?.decimals ?? (system ? 8 : null),
      },
      trusted: row?.trusted === true,
      scam: row?.scam === true,
      holders_count: nonnegative(row?.holders?.count),
      has_markets: !!(row?.markets || row?.pools),
      marketdata: {
        price:
          !system && waxRate && price && !row?.scam
            ? nonnegative(price / waxRate)
            : null,
        price_usd: reliable ? price : null,
        indicative_price_usd: !reliable && !row?.scam ? price : null,
        price_reliable: reliable,
        marketcap_usd: system
          ? nonnegative(gecko?.market_cap?.usd) || null
          : null,
        change_24hr:
          price && !row?.scam && Number.isFinite(change) ? change! : null,
        volume_24hr: null,
        volume_24hr_usd: nonnegative(row?.volume_usd?.total),
        tvl_usd: nonnegative(row?.tvl_usd),
      },
    });
  }
  // Publish in the same turn as the supply read, before another scan can finish.
  cache.tokens = rank(tokens);
  cache.tokensUpdatedAt = Date.now();
  return true;
}

interface TokenSupplyRow {
  supply: string;
  max_supply: string;
}

async function refreshSupplies(cache: CacheData) {
  const supplies = new Map<string, Token["supply"]>();
  const now = Date.now();
  const due = cache.tokens.filter(
    ({ key }) => (cache.supplyRefreshAt?.[key] ?? 0) <= now,
  );
  if (!due.length) return;
  const pending = due.values();
  async function worker() {
    for (const { key, account, symbol } of pending) {
      const stats = await BlockchainApiManager.getTableRows<TokenSupplyRow>({
        code: account,
        scope: symbol,
        table: "stat",
        limit: 1,
      }).catch(() => undefined);
      const row = stats?.rows?.[0];
      if (typeof row?.supply !== "string" || typeof row.max_supply !== "string")
        continue;
      const issued = row.supply.split(" ");
      const max = row.max_supply.split(" ");
      if (
        !/^\d+(\.\d+)?$/.test(issued[0]) ||
        !/^\d+(\.\d+)?$/.test(max[0]) ||
        issued[1] !== symbol ||
        max[1] !== symbol
      )
        continue;
      const circulating = nonnegative(Number(issued[0]));
      const maximum = nonnegative(Number(max[0]));
      if (circulating === null || !maximum || circulating > maximum) continue;
      supplies.set(key, {
        circulating,
        max: maximum,
        precision: issued[0].split(".")[1]?.length ?? 0,
      });
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  // Quotes can refresh while the workers run. Apply supplies to the latest snapshot.
  for (const token of cache.tokens)
    token.supply = supplies.get(token.key) ?? token.supply;
  const finished = Date.now();
  const next = (cache.supplyRefreshAt ??= {});
  for (const { key } of due)
    next[key] = finished + (supplies.has(key) ? 6 * 60 : 30) * 60_000;
  if (supplies.size) rank(cache.tokens);
}

export default {
  getMarketData,
  refreshTokens,
  refreshSupplies,
  tokenStats,
};
