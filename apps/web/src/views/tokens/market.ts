/// <reference lib="es2023.intl" />
import ApiManager from "../../app/services/apiManager";
import { positivePrice } from "../../app/utilities/account-prices";
import { shortNumberFormat } from "../../app/utilities/format";
import { isSystemToken } from "../../app/utilities/tokens";

export const tokenStatsQuery = {
  queryKey: ["tokens_stats"],
  queryFn: () => ApiManager.getTokensStats(),
  refetchInterval: 5 * 60_000,
};

const minimumVolume = 1000;
export const unavailable = "—";

export function numeric(value: unknown): number | null {
  if (typeof value === "string" && value.trim()) value = Number(value);
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function nonnegative(value: unknown) {
  const n = numeric(value);
  return n !== null && n >= 0 ? n : null;
}

const twoDecimals = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const small = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 8 });
const quantity = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 18,
});

export function amount(value: unknown, unit = "") {
  const n = nonnegative(value);
  return n === null
    ? unavailable
    : quantity.format(typeof value === "string" ? (value as `${number}`) : n) +
        (unit ? " " + unit : "");
}

export function price(value: unknown, unit = "USD") {
  const n = numeric(value);
  if (n === null || n < 0) return unavailable;
  const formatted = n > 0 && n < 1 ? small.format(n) : twoDecimals.format(n);
  return unit === "USD" ? "$" + formatted : formatted + " " + unit;
}

export function usd(value: unknown, compact = false) {
  const n = numeric(value);
  if (n === null || n < 0) return unavailable;
  return compact && n >= 1000 ? "$" + shortNumberFormat(n) : price(n);
}

export function percent(value: number | null) {
  if (value === null || !Number.isFinite(value)) return unavailable;
  return (
    (value !== 0 && Math.abs(value) < 0.01 ? small : twoDecimals).format(
      value,
    ) + "%"
  );
}

type Pair = {
  exchange?: string;
  id?: string;
  pair_quote?: string;
  quote?: {
    price?: number;
    price_usd?: number;
    volume_base_24hr?: number;
    volume_quote_24hr?: number;
    volume_base_24hr_usd?: number;
  };
};

export type MarketToken = {
  account: string;
  symbol: string;
  supply?: { circulating?: number; max?: number; precision?: number };
  marketdata?: {
    price_usd?: number;
    price?: number;
    marketcap_usd?: number;
    volume_24hr_usd?: number;
    volume_24hr?: number;
    change_24hr?: number;
  };
  pairs?: Pair[];
};

type WaxStats = { token_price_usd?: number; market_cap_usd?: number };

export function marketFor(token?: MarketToken, stats?: WaxStats) {
  const system = !!token && isSystemToken(token.account, token.symbol);
  const data = token?.marketdata;
  const pairs = Array.isArray(token?.pairs) ? token.pairs.filter(Boolean) : [];
  const noPairs = token?.pairs?.length === 0;
  // Older providers filled all fields with zeros on metadata-only listings.
  const unpriced =
    noPairs &&
    numeric(data?.price_usd) === 0 &&
    numeric(data?.marketcap_usd) === 0 &&
    numeric(data?.price) === 0;
  const quote = unpriced ? undefined : data;
  const pair = pairs[0];
  const alcor =
    pairs.length === 1 &&
    pair.exchange === "Alcor" &&
    pair.pair_quote === "WAX";
  // Alcor reports a zero last price until a pair trades.
  const noTrade = alcor && numeric(quote?.price) === 0;
  const priceWax = noTrade ? null : nonnegative(quote?.price);
  // A positive WAX price cannot convert to exactly zero USD.
  const conversionMissing = priceWax > 0 && numeric(quote?.price_usd) === 0;
  const usdQuote = conversionMissing ? undefined : quote;
  let volume = nonnegative(usdQuote?.volume_24hr_usd);
  let units = nonnegative(quote?.volume_24hr);
  if (system && noPairs) {
    if (volume === 0) volume = null;
    if (units === 0) units = null;
  }

  // Legacy Alcor listings put WAX volume in the token field and token units
  // in the pair's quote field. Recover the USD rate from the same snapshot.
  const legacy =
    alcor &&
    pair.quote?.volume_base_24hr === undefined &&
    nonnegative(pair.quote?.volume_quote_24hr) !== null &&
    units !== null;
  let markets = pairs;
  if (legacy) {
    const waxVolume = units;
    units = nonnegative(pair.quote.volume_quote_24hr);
    const priceUsd = positivePrice(usdQuote?.price_usd);
    volume =
      priceWax > 0 && priceUsd
        ? nonnegative(waxVolume * (priceUsd / priceWax))
        : null;
    markets = [
      {
        ...pair,
        quote: {
          ...pair.quote,
          volume_base_24hr: units,
          volume_quote_24hr: waxVolume,
          volume_base_24hr_usd: volume,
        },
      },
    ];
  }
  // Older refreshes stored two zeros when the chain stat lookup failed.
  const missingSupply =
    numeric(token?.supply?.max) === 0 &&
    numeric(token?.supply?.circulating) === 0;
  // Statistics refresh every five minutes, listings every six hours.
  const cap = system
    ? (positivePrice(stats?.market_cap_usd) ??
      positivePrice(data?.marketcap_usd) ??
      null)
    : noTrade || missingSupply
      ? null
      : nonnegative(usdQuote?.marketcap_usd);
  let excluded: string | null = null;
  if (system && cap === null) excluded = "Market cap unavailable";
  else if (!system) {
    if (volume === null) excluded = "Volume unavailable";
    else if (volume < minimumVolume) excluded = "Low volume";
    else if (cap === null || cap <= 0) excluded = "No positive market cap";
  }

  return {
    system,
    priceUsd: system
      ? (positivePrice(stats?.token_price_usd) ??
        positivePrice(data?.price_usd) ??
        null)
      : noTrade
        ? null
        : nonnegative(usdQuote?.price_usd),
    issued: missingSupply ? null : nonnegative(token?.supply?.circulating),
    max: missingSupply ? null : nonnegative(token?.supply?.max),
    priceWax,
    pairs: markets,
    change: noTrade ? null : numeric(quote?.change_24hr),
    volume,
    units,
    cap,
    excluded,
  };
}

// Ignore provider subtotals. Some include WAX and others may already exclude it.
export function summarizeMarkets(
  markets: ReturnType<typeof marketFor>[],
  stats?: WaxStats,
) {
  const wax = markets.find((market) => market.system);
  const waxCap = wax?.cap ?? positivePrice(stats?.market_cap_usd) ?? null;
  const included = markets.filter(
    (market) => !market.system && !market.excluded,
  );
  const subtotal = included.length
    ? included.reduce((sum, market) => sum + market.cap, 0)
    : null;
  return {
    waxPrice: wax?.priceUsd ?? positivePrice(stats?.token_price_usd) ?? null,
    waxCap,
    subtotal,
    combined: waxCap !== null && subtotal !== null ? waxCap + subtotal : null,
  };
}
