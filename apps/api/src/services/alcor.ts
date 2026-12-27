import FetchManager from "./fetchManager.js";

const api = "https://api.alcor.exchange/wax";
const analytics = api + "/analytics/tokens";
const pageSize = 500;

export function validToken(symbol: string, account: string) {
  return (
    typeof symbol === "string" &&
    /^[A-Z]{1,7}$/.test(symbol) &&
    typeof account === "string" &&
    /^(?!\.+$)[a-z1-5.]{1,12}[a-j1-5.]?$/.test(account)
  );
}

export function nonnegative(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

export interface AnalyticsToken {
  token_id: string;
  symbol: string;
  contract: string;
  decimals: number;
  price_usd: number | null;
  price_reliable: boolean;
  trusted: boolean;
  scam: boolean;
  volume_usd: { total: number | null };
  change_24h: number | null;
  tvl_usd: number | null;
  holders: { count: number } | null;
  pools: number;
  markets: number;
}

interface TokenPage {
  chain: string;
  window: string;
  page: number;
  total: number;
  items: AnalyticsToken[];
}

export async function getAnalytics() {
  const tokens = new Map<string, AnalyticsToken>();
  let total: number | undefined;
  for (let page = 1; ; page++) {
    const data = await FetchManager.get<TokenPage>(
      `${analytics}?window=24h&limit=${pageSize}&page=${page}`,
    );
    total ??= data.total;
    if (
      data.chain !== "wax" ||
      data.window !== "24h" ||
      data.page !== page ||
      !Number.isSafeInteger(total) ||
      total <= 0 ||
      data.total !== total ||
      !Array.isArray(data.items) ||
      data.items.length !== Math.min(pageSize, total - tokens.size)
    )
      throw new Error("Incomplete Alcor token page");
    for (const row of data.items) {
      const key = `${row.symbol}-wax-${row.contract}`;
      if (
        !validToken(row.symbol, row.contract) ||
        row.token_id !== `${row.symbol.toLowerCase()}-${row.contract}` ||
        tokens.has(key) ||
        typeof row.price_reliable !== "boolean" ||
        typeof row.scam !== "boolean" ||
        !Number.isInteger(row.decimals) ||
        row.decimals < 0 ||
        row.decimals > 18 ||
        (row.price_usd !== null && nonnegative(row.price_usd) === null) ||
        (row.volume_usd?.total !== null &&
          nonnegative(row.volume_usd?.total) === null) ||
        !Number.isSafeInteger(row.pools) ||
        row.pools < 0 ||
        !Number.isSafeInteger(row.markets) ||
        row.markets < 0
      )
        throw new Error("Invalid or duplicate Alcor token");
      tokens.set(key, row);
    }
    if (tokens.size === total) return tokens;
  }
}

interface Asset {
  symbol: string;
  contract: string;
  id: string;
}
interface PoolAsset extends Asset {
  reserve: string | null;
}
interface TokenDetails {
  token_id: string;
  market_list: {
    base: Asset;
    quote: Asset;
    paused: boolean;
    last_price: number | null;
    volume_usd: number | null;
  }[];
  pool_list: {
    pool_id: number;
    token_a: PoolAsset;
    token_b: PoolAsset;
    active: boolean;
    fee_tier: number;
    tvl_usd: number | null;
    volume_usd: number | null;
    apr?: { total: number | null } | null;
  }[];
}

async function fetchMarkets(id: string) {
  const data = await FetchManager.get<TokenDetails>(
    `${analytics}/${id}?window=24h`,
    { timeout: 3_000 },
  );
  if (
    data.token_id !== id ||
    !Array.isArray(data.market_list) ||
    !Array.isArray(data.pool_list)
  )
    throw new Error("Invalid Alcor market details");

  function pairId(a: Asset, b: Asset) {
    if (
      ![a, b].every(
        (t) =>
          validToken(t.symbol, t.contract) &&
          t.id === `${t.symbol.toLowerCase()}-${t.contract}`,
      ) ||
      (a.id !== id && b.id !== id)
    )
      throw new Error("Invalid Alcor pair");
    return `${a.id}_${b.id}`;
  }
  const pairs = data.market_list
    .map(({ base, quote, last_price, volume_usd, paused }) => ({
      id: pairId(base, quote),
      exchange: "Alcor",
      pair_base: base.symbol,
      pair_quote: quote.symbol,
      paused,
      quote: {
        price: nonnegative(last_price) || null,
        volume_base_24hr_usd: nonnegative(volume_usd),
      },
    }))
    .sort(
      (a, b) =>
        (b.quote.volume_base_24hr_usd ?? -1) -
        (a.quote.volume_base_24hr_usd ?? -1),
    );
  const pools = data.pool_list
    .map((pool) => {
      // Show the selected token first while retaining Alcor's swap URL order.
      const [base, quote] =
        pool.token_a.id === id
          ? [pool.token_a, pool.token_b]
          : [pool.token_b, pool.token_a];
      return {
        id: pool.pool_id,
        pair: pairId(pool.token_a, pool.token_b),
        base: base.symbol,
        baseContract: base.contract,
        baseReserve: base.reserve ?? null,
        quote: quote.symbol,
        quoteContract: quote.contract,
        quoteReserve: quote.reserve ?? null,
        active: pool.active,
        fee: nonnegative(pool.fee_tier) === null ? null : pool.fee_tier / 10000,
        tvl: nonnegative(pool.tvl_usd),
        volume: nonnegative(pool.volume_usd),
        apr: nonnegative(pool.apr?.total),
      };
    })
    .sort(
      (a, b) =>
        (b.volume ?? -1) - (a.volume ?? -1) ||
        (b.tvl ?? -1) - (a.tvl ?? -1) ||
        a.id - b.id,
    );
  return { pairs, pools };
}

const markets = new Map<
  string,
  { refreshAt: number; data: Awaited<ReturnType<typeof fetchMarkets>> }
>();
const pending = new Map<string, ReturnType<typeof fetchMarkets>>();

export async function getMarkets(symbol: string, account: string) {
  const id = `${symbol.toLowerCase()}-${account}`;
  const cached = markets.get(id);
  if (cached && Date.now() < cached.refreshAt) return cached.data;
  const request = pending.get(id);
  if (request) return request;
  const refresh = fetchMarkets(id)
    .then((data) => {
      markets.delete(id);
      if (markets.size >= 100) markets.delete(markets.keys().next().value!);
      markets.set(id, { refreshAt: Date.now() + 300_000, data });
      return data;
    })
    .catch((err) => {
      if (!cached) throw err;
      cached.refreshAt = Date.now() + 60_000;
      return cached.data;
    })
    .finally(() => pending.delete(id));
  pending.set(id, refresh);
  return refresh;
}

interface HolderData {
  chain: string;
  tokenId: string;
  stats: { count: number };
  holders: { account: string; amount: string }[];
}

export async function getHolders(
  symbol: string,
  account: string,
  limit: 1 | 500,
) {
  const id = `${symbol.toLowerCase()}-${account}`;
  const data = await FetchManager.get<HolderData>(
    `${api}/tokens/${id}/holders?limit=${limit}`,
    { timeout: 3_000 },
  );
  if (
    data.chain !== "wax" ||
    data.tokenId !== id ||
    !Number.isSafeInteger(data.stats?.count) ||
    data.stats.count < 0 ||
    !Array.isArray(data.holders) ||
    (!data.holders.length && data.stats.count > 0) ||
    !data.holders.every(
      (row) =>
        typeof row.account === "string" &&
        row.account &&
        typeof row.amount === "string" &&
        /^\d+(\.\d+)?$/.test(row.amount),
    )
  )
    throw new Error("Invalid Alcor holder response");
  return data;
}
