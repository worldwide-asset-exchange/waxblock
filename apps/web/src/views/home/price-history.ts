import FetchManager from "../../app/services/fetchManager";

export const ranges = [1, 7, 30, 365] as const;
export type Days = (typeof ranges)[number];
export type Quote = { time: number; usd: number };

const minute = 60_000;
const day = 1440 * minute;
const searchMinutes = 30;

export async function getPriceHistory(days: Days, signal: AbortSignal) {
  try {
    const response = await FetchManager.get("https://api.coingecko.com", {
      path: "/api/v3/coins/wax/market_chart",
      params: { vs_currency: "usd", days: String(days) },
      singleEndpoint: true,
      timeout: 5000,
      signal,
    });
    // Automatic granularity is five minutes, hourly, or daily.
    const interval = days === 1 ? 5 : days === 365 ? 1440 : 60;
    return {
      source: "CoinGecko",
      points: historyPoints(response?.prices, days, interval * minute),
    };
  } catch {
    // Keyless requests can be rate-limited without CORS headers.
    signal.throwIfAborted();
  }

  // DefiLlama limits charts to 500 points. Request the whole window from
  // one source so price changes never compare two providers' snapshots.
  const minutes = { 1: 15, 7: 60, 30: 120, 365: 1440 }[days];
  const response = await FetchManager.get("https://coins.llama.fi", {
    path: "/chart/coingecko:wax",
    params: {
      span: String((days * 1440) / minutes + 1),
      period: minutes + "m",
      searchWidth: searchMinutes + "m",
    },
    singleEndpoint: true,
    signal,
  });
  const coin = response?.coins?.["coingecko:wax"];
  if (coin?.symbol !== "WAXP" || !Array.isArray(coin.prices))
    throw new Error("Missing WAXP quote");
  const prices = coin.prices.map(
    (row: { timestamp?: number; price?: number }) =>
      Number.isSafeInteger(row?.timestamp)
        ? [row.timestamp * 1000, row.price]
        : null,
  );
  return {
    source: "DefiLlama",
    points: historyPoints(
      prices,
      days,
      minutes * minute,
      searchMinutes * minute,
    ),
  };
}

function historyPoints(
  prices: unknown,
  days: Days,
  interval: number,
  searchWidth = 0,
): Quote[] {
  const now = Date.now();
  const quotes = new Map<number, number>();
  if (!Array.isArray(prices)) throw new Error("Missing WAX/USD history");
  for (const row of prices) {
    if (!Array.isArray(row)) continue;
    const [time, usd] = row;
    if (
      Number.isSafeInteger(time) &&
      time >= now - days * day - day &&
      // The provider clock can run slightly ahead of the browser.
      time <= now + 5 * minute &&
      Number.isFinite(usd) &&
      usd > 0
    )
      quotes.set(time, usd);
  }
  const points = Array.from(quotes, ([time, usd]) => ({ time, usd })).sort(
    (a, b) => a.time - b.time,
  );
  // DefiLlama can shift both endpoints within its search window. Keep the
  // gap check tied to the actual sampling interval.
  const tolerance = 2 * Math.max(interval, searchWidth);
  const last = points[points.length - 1];
  if (
    points.length < 2 ||
    now - last.time > Math.max(30 * minute, tolerance) ||
    Math.abs(last.time - points[0].time - days * day) > tolerance ||
    points.some((p, i) => i > 0 && p.time - points[i - 1].time > 4 * interval)
  )
    throw new Error("Incomplete WAX/USD history");
  return points;
}
