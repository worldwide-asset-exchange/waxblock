import config from "../../app/config";
import { positivePrice } from "../../app/utilities/account-prices";
import {
  getTokenKey,
  isSystemToken,
  type TokenBalance,
} from "../../app/utilities/tokens";
import { amount, marketFor, type MarketToken } from "../tokens/market";

type Stake = { cpu_weight: string; net_weight: string };
export type Delegation = Stake & { from: string; to: string };
export type Account = {
  account_name: string;
  core_liquid_balance?: string;
  self_delegated_bandwidth?: Stake;
  refund_request?: { cpu_amount: string; net_amount: string };
};

type Holding = { contract: string; symbol: string; units: bigint };
export type Balances = {
  liquid: bigint;
  staked: bigint;
  refunding: bigint;
  tokens: Holding[];
  missingStake: boolean;
  missingTokens: boolean;
};

// Keep a common scale across providers and token precisions. Only quotes use floating point.
const scale = 18;
const decimal = new Intl.NumberFormat("en-US", {
  useGrouping: false,
  maximumFractionDigits: scale,
});
function units(value: string | number) {
  const text = typeof value === "number" ? decimal.format(value) : value;
  if (typeof text !== "string" || !/^\d{1,20}(?:\.\d{1,18})?$/.test(text))
    return;
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole + fraction.padEnd(scale, "0"));
}

export function formatUnits(value: bigint) {
  return amount(value.toString() + "e-" + scale);
}

function coreUnits(asset: string) {
  const [value, symbol] = typeof asset === "string" ? asset.split(" ") : [];
  const parsed = units(value);
  if (symbol !== config.token_symbol || parsed === undefined)
    throw new Error("Invalid core asset");
  return parsed;
}

function stakeUnits(stake: Stake) {
  return coreUnits(stake.cpu_weight) + coreUnits(stake.net_weight);
}

export function accountBalances(
  account: Account,
  delegations: { rows: Delegation[]; more?: boolean } | null,
  balances: TokenBalance[] | null,
): Balances {
  const refund = account.refund_request;
  const refunding = refund
    ? coreUnits(refund.cpu_amount) + coreUnits(refund.net_amount)
    : 0n;
  const owned = new Map<string, bigint>();
  if (account.self_delegated_bandwidth)
    owned.set(
      account.account_name,
      stakeUnits(account.self_delegated_bandwidth),
    );
  let missingStake = !Array.isArray(delegations?.rows) || !!delegations?.more;
  if (Array.isArray(delegations?.rows)) {
    for (const row of delegations.rows) {
      if (row?.from !== account.account_name || owned.has(row.to)) continue;
      try {
        owned.set(row.to, stakeUnits(row));
      } catch {
        missingStake = true;
      }
    }
  }
  let staked = 0n;
  for (const value of owned.values()) staked += value;
  let liquid =
    account.core_liquid_balance == null
      ? undefined
      : coreUnits(account.core_liquid_balance);
  let missingTokens = !Array.isArray(balances);
  const tokens = new Map<string, Holding>();
  for (const row of balances ?? []) {
    const value = units(row?.amount);
    if (
      value === undefined ||
      typeof row?.contract !== "string" ||
      !/^(?!.*\.$)[a-z1-5.]{1,12}[a-j1-5]?$/.test(row.contract) ||
      typeof row.currency !== "string" ||
      !/^[A-Z]{1,7}$/.test(row.currency)
    ) {
      missingTokens = true;
      continue;
    }
    if (isSystemToken(row.contract, row.currency)) {
      liquid ??= value;
      continue;
    }
    const key = getTokenKey(row.contract, row.currency);
    if (value > 0n && !tokens.has(key))
      tokens.set(key, {
        contract: row.contract,
        symbol: row.currency,
        units: value,
      });
  }
  return {
    liquid: liquid ?? 0n,
    staked,
    refunding,
    tokens: [...tokens.values()],
    missingStake,
    missingTokens,
  };
}

export function pricesFor(markets: MarketToken[], corePrice?: number) {
  const prices = new Map<string, number>();
  for (const token of markets) {
    if (!token?.account || !token.symbol) continue;
    const market = marketFor(token);
    const price = positivePrice(market.priceUsd);
    if (price && !market.indicative)
      prices.set(getTokenKey(token.account, token.symbol), price);
  }
  const quote = positivePrice(corePrice);
  if (quote) prices.set(getTokenKey("eosio.token", config.token_symbol), quote);
  return prices;
}

export function summarize(accounts: Balances[], prices: Map<string, number>) {
  let liquid = 0n,
    staked = 0n,
    refunding = 0n;
  const core = {
    contract: "eosio.token",
    symbol: config.token_symbol,
    units: 0n,
  };
  const holdings = new Map([[getTokenKey(core.contract, core.symbol), core]]);
  for (const account of accounts) {
    liquid += account.liquid;
    staked += account.staked;
    refunding += account.refunding;
    for (const token of account.tokens) {
      const key = getTokenKey(token.contract, token.symbol);
      const existing = holdings.get(key);
      if (existing) existing.units += token.units;
      else holdings.set(key, { ...token });
    }
  }
  core.units = liquid + staked + refunding;
  let totalUsd: number | undefined;
  let unpriced = 0;
  const tokens = Array.from(holdings, ([key, token]) => {
    const quote = prices.get(key);
    const value = quote && (Number(token.units) / 10 ** scale) * quote;
    const usd = Number.isFinite(value) ? value : undefined;
    if (usd === undefined && token.units > 0n) unpriced++;
    if (usd !== undefined && (token.units > 0n || holdings.size === 1))
      totalUsd = (totalUsd ?? 0) + usd;
    return { ...token, key, usd };
  });
  return { liquid, staked, refunding, tokens, totalUsd, unpriced };
}
