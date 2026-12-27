import { expect, test } from "vitest";

import type { RammarketRow } from "../../app/types/blockchain";
import {
  estimateLimit,
  parseAmount,
  quoteRam,
  readMarket,
  type ResourceAccount,
} from "./estimates";

const row: RammarketRow = {
  base: { balance: "128342562372 RAM" },
  quote: { balance: "53774466.88548842 WAX" },
};

test.each([
  ["bytes", "1024", 1024n],
  ["KiB", "1.5", 1536n],
  ["MiB", "0.5", 524288n],
  ["token", "90071992.54740993", 9007199254740993n],
  ["bytes", "0.1", null],
  ["KiB", "0.1", null],
  ["token", "0.000000001", null],
  ["token", "-3", null],
  ["token", "0", null],
  ["token", "1e9", null],
  ["token", "46116860184.27387904", null],
] as const)("parses %s input %s without rounding", (unit, input, expected) => {
  expect(parseAmount(input, unit)).toBe(expected);
});

test.each([
  {},
  { ...row, base: { balance: "0 RAM" } },
  { ...row, base: { balance: "1000 RAMCORE" } },
  { ...row, quote: { balance: "1.00000000 EOS" } },
  { ...row, quote: { balance: "1.0000 WAX" } },
  { ...row, quote: { balance: "0.00000000 WAX" } },
  { ...row, quote: { balance: "12x.00000000 WAX" } },
] satisfies RammarketRow[])("rejects invalid reserves %j", (market) => {
  expect(readMarket(market)).toBeNull();
});

test("accounts for market depth and rounds buy and sale fees up", () => {
  const market = { bytes: 10000n, tokens: 100000000n };
  expect(quoteRam(market, 1000n, "bytes")).toEqual({
    payment: 11166947n,
    fee: 55835n,
    bytes: 1000n,
    impact: 0.11111112,
    sale: 9045454n,
  });
  expect(quoteRam(market, 100000001n, "token")).toEqual({
    payment: 100000001n,
    fee: 500001n,
    bytes: 4987n,
    impact: 0.995,
  });
  expect(quoteRam(market, 10000n, "bytes")).toBeNull();
  expect(quoteRam(market, 1n, "token")).toBeNull();
});

test("the estimated budget is the least payment that covers each target", () => {
  const market = readMarket(row)!;
  for (let bytes = 1n; bytes < market.bytes / 2n; bytes = bytes * 2n + 1n) {
    const { payment } = quoteRam(market, bytes, "bytes")!;
    expect(quoteRam(market, payment, "token")!.bytes).toBeGreaterThanOrEqual(
      bytes,
    );
    expect(quoteRam(market, payment - 1n, "token")?.bytes ?? 0n).toBeLessThan(
      bytes,
    );
  }
});

test("scales limits in microseconds and bytes independently of unavailable weights", () => {
  const account: ResourceAccount = {
    cpu_limit: { max: "1400523152848" },
    cpu_weight: "93669404978731954",
    net_limit: { max: 2048 },
    net_weight: 500000000,
  };
  const stake = parseAmount("10", "token")!;
  expect(estimateLimit(account, "cpu", stake)).toBe(14951n);
  expect(estimateLimit(account, "net", stake)).toBe(4096n);
  expect(
    estimateLimit({ ...account, cpu_limit: { max: -1 } }, "cpu", stake),
  ).toBeNull();
  expect(estimateLimit({ ...account, net_weight: 0 }, "net", stake)).toBeNull();
});
