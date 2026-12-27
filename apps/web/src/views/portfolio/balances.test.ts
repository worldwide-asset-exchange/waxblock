import { expect, test } from "vitest";

import type { TokenBalance } from "../../app/utilities/tokens";
import {
  accountBalances,
  formatUnits,
  pricesFor,
  summarize,
  type Account,
  type Delegation,
} from "./balances";

const alice: Account = {
  account_name: "alice",
  core_liquid_balance: "1.00000001 WAX",
  self_delegated_bandwidth: {
    cpu_weight: "2.00000000 WAX",
    net_weight: "1.00000000 WAX",
  },
  refund_request: {
    cpu_amount: "0.50000000 WAX",
    net_amount: "0.49999999 WAX",
  },
};
const stake: Delegation = {
  from: "alice",
  to: "bob",
  cpu_weight: "3.00000000 WAX",
  net_weight: "2.00000000 WAX",
};
const wax: TokenBalance = {
  contract: "eosio.token",
  currency: "WAX",
  amount: "90",
};
const coin: TokenBalance = {
  contract: "token.one",
  currency: "COIN",
  amount: "0.1",
};

test("uses chain liquid once, counts only owned stake and keeps each contract's quote separate", () => {
  const first = accountBalances(
    alice,
    {
      rows: [
        stake,
        stake,
        { ...stake, to: "alice" },
        { ...stake, from: "bob", to: "alice" },
      ],
    },
    [
      wax,
      coin,
      coin,
      { ...coin, contract: "token.two", amount: 20 },
      { ...wax, contract: "other" },
    ],
  );
  const second = accountBalances({ account_name: "bob" }, { rows: [stake] }, [
    { ...wax, amount: 2 },
    { ...coin, amount: 0.2 },
  ]);
  const prices = pricesFor(
    [
      { account: "token.one", symbol: "COIN", marketdata: { price_usd: 10 } },
      { account: "token.two", symbol: "COIN", marketdata: { price_usd: 0 } },
      { account: "eosio.token", symbol: "WAX", marketdata: { price_usd: 5 } },
    ],
    0.5,
  );
  const result = summarize([first, second], prices);
  expect(formatUnits(result.liquid)).toBe("3.00000001");
  expect(formatUnits(result.staked)).toBe("8");
  expect(formatUnits(result.refunding)).toBe("0.99999999");
  expect(
    result.tokens.map((row) => [row.key, formatUnits(row.units), row.usd]),
  ).toEqual([
    ["eosio.token-wax", "12", 6],
    ["token.one-coin", "0.3", 3],
    ["token.two-coin", "20", undefined],
    ["other-wax", "90", undefined],
  ]);
  expect(result.totalUsd).toBe(9);
  expect(summarize([first], prices).totalUsd).toBe(6);
});

test("preserves smallest units when aggregating decimal strings beyond safe integer range", () => {
  const large = accountBalances(
    { account_name: "alice", core_liquid_balance: "100000000.00000001 WAX" },
    { rows: [] },
    [{ ...coin, amount: "0.000000000000000001" }],
  );
  const summary = summarize([large, large], new Map());
  expect(formatUnits(summary.liquid)).toBe("200,000,000.00000002");
  expect(formatUnits(summary.tokens[1].units)).toBe("0.000000000000000002");
  expect(summary.totalUsd).toBeUndefined();
});

test.each([
  { scam: true, marketdata: { price_usd: 100 } },
  { marketdata: { price_usd: 100, price_reliable: false } },
  { marketdata: { price_usd: -1 } },
  { marketdata: { price_usd: Infinity } },
  { marketdata: { price_usd: 0 } },
])(
  "an unpriced holding never becomes a zero-dollar portfolio with %j",
  (market) => {
    const prices = pricesFor(
      [{ account: "token.one", symbol: "COIN", ...market }],
      0.05,
    );
    const balances = accountBalances({ account_name: "alice" }, { rows: [] }, [
      coin,
    ]);
    expect(summarize([balances], prices).totalUsd).toBeUndefined();
  },
);
