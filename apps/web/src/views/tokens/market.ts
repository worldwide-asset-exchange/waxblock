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

const twoDecimals = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const small = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 5 });
const quantity = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 18,
});

export function amount(value: unknown, unit = "") {
  const n = numeric(value);
  return n === null
    ? unavailable
    : quantity.format(n) + (unit ? " " + unit : "");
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

type MarketToken = {
  account: string;
  symbol: string;
  marketdata?: {
    price_usd?: number;
    price?: number;
    marketcap_usd?: number;
    volume_24hr_usd?: number;
    volume_24hr?: number;
    change_24hr?: number;
  };
  pairs?: unknown[];
};

type WaxStats = { token_price_usd?: number; market_cap_usd?: number };

export function marketFor(token?: MarketToken, stats?: WaxStats) {
  const system = !!token && isSystemToken(token.account, token.symbol);
  const data = token?.marketdata;
  const noPairs = token?.pairs?.length === 0;
  // Legacy providers zero-fill metadata-only listings and don't track WAX volume.
  const unpriced =
    noPairs &&
    data?.price_usd === 0 &&
    data.marketcap_usd === 0 &&
    data.price === 0;
  const quote = unpriced ? undefined : data;
  const volume =
    system && noPairs && data?.volume_24hr_usd === 0
      ? null
      : numeric(quote?.volume_24hr_usd);
  // Statistics refresh every five minutes, listings every six hours.
  // Providers use zero for missing WAX quotes in both responses.
  const cap = system
    ? (positivePrice(stats?.market_cap_usd) ??
      positivePrice(data?.marketcap_usd) ??
      null)
    : numeric(quote?.marketcap_usd);
  let excluded: string | null = null;
  if (!system) {
    if (volume === null || volume < 0) excluded = "Volume unavailable";
    else if (volume < minimumVolume) excluded = "Low volume";
    else if (cap === null || cap <= 0) excluded = "No positive market cap";
  }

  return {
    system,
    priceUsd: system
      ? (positivePrice(stats?.token_price_usd) ??
        positivePrice(data?.price_usd) ??
        null)
      : numeric(quote?.price_usd),
    priceWax: numeric(quote?.price),
    change: numeric(quote?.change_24hr),
    volume,
    units:
      system && noPairs && data?.volume_24hr === 0
        ? null
        : numeric(quote?.volume_24hr),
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
