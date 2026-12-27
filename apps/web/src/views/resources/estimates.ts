import config from "../../app/config";
import type { RammarketRow } from "../../app/types/blockchain";

const maxAsset = (1n << 62n) - 1n;
const sizes = { bytes: 1n, KiB: 1024n, MiB: 1048576n };
export type Unit = keyof typeof sizes | "token";

// Keep token amounts in the smallest on-chain unit, even above MAX_SAFE_INTEGER.
export function parseAmount(input: string, unit: Unit) {
  if (input.length > 40 || !/^\d+(\.\d+)?$/.test(input)) return null;
  const [whole, fraction = ""] = input.split(".");
  let amount: bigint;
  if (unit === "token") {
    const precision = config.token_precision;
    if (
      !Number.isInteger(precision) ||
      precision < fraction.length ||
      precision > 18
    )
      return null;
    amount = BigInt(whole + fraction.padEnd(precision, "0"));
  } else {
    const scaled = BigInt(whole + fraction) * sizes[unit];
    const divisor = 10n ** BigInt(fraction.length);
    if (scaled % divisor !== 0n) return null;
    amount = scaled / divisor;
  }
  return amount > 0n && amount <= maxAsset ? amount : null;
}

type Market = { bytes: bigint; tokens: bigint };

export function readMarket(row?: RammarketRow): Market | null {
  const base = row?.base?.balance;
  const quote = row?.quote?.balance;
  if (typeof base !== "string" || typeof quote !== "string") return null;
  const [amount, symbol, extra] = quote.split(" ");
  if (
    symbol !== config.token_symbol ||
    extra !== undefined ||
    (amount.split(".")[1]?.length ?? 0) !== config.token_precision
  )
    return null;
  const bytes = parseAmount(/^(\d+) RAM$/.exec(base)?.[1] ?? "", "bytes");
  const tokens = parseAmount(amount, "token");
  return bytes && tokens ? { bytes, tokens } : null;
}

const ceilDivide = (n: bigint, d: bigint) => (n + d - 1n) / d;

// eosio.system::buyram deducts ceil(payment / 200) before the Bancor swap.
// For a size target, round up both inversions to fund at least that many bytes.
export function quoteRam(market: Market, amount: bigint, unit: Unit) {
  const { bytes: reserve, tokens } = market;
  let payment: bigint;
  if (unit === "token") {
    payment = amount;
  } else {
    if (amount >= reserve) return null;
    const required = ceilDivide(tokens * amount, reserve - amount);
    payment = ceilDivide(required * 200n, 199n);
  }
  const fee = ceilDivide(payment, 200n);
  const net = payment - fee;
  if (payment > maxAsset || tokens + net > maxAsset) return null;
  const bytes = (reserve * net) / (tokens + net);
  if (bytes <= 0n) return null;

  // The pre-fee average price on the curve is (tokens + net) / reserve.
  const impact = Number(net) / Number(tokens);
  const sale = unit === "token" ? undefined : saleProceeds(market, amount);
  return { bytes, payment, fee, impact, sale };
}

// A separate sellram at the current reserves, not a sale after the purchase.
function saleProceeds(market: Market, bytes: bigint) {
  const gross = (market.tokens * bytes) / (market.bytes + bytes);
  return gross > 1n ? gross - ceilDivide(gross, 200n) : null;
}

export type ResourceAccount = {
  cpu_weight?: number | string;
  net_weight?: number | string;
  cpu_limit?: { max?: number | string };
  net_limit?: { max?: number | string };
};

function positiveInteger(value: number | string | undefined) {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0)
    return BigInt(value);
  if (
    typeof value === "string" &&
    /^\d{1,19}$/.test(value) &&
    BigInt(value) > 0n
  )
    return BigInt(value);
  return null;
}

export function estimateLimit(
  account: ResourceAccount | undefined,
  resource: "cpu" | "net",
  stake: bigint,
) {
  const max = positiveInteger(account?.[`${resource}_limit`]?.max);
  const weight = positiveInteger(account?.[`${resource}_weight`]);
  return max && weight ? (stake * max) / weight : null;
}
