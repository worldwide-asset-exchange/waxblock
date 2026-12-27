// Both top-holder providers return at most 500 rows. Never infer a ranking
// from a truncated or duplicate set of accounts.
const rankingLimit = 500;

export type Holder = {
  account: string;
  balance: string | null;
  rank: number | null;
  share: number | null;
};

function tokenUnits(value: unknown, precision: number) {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER)
      return null;
    // JSON numbers below 0.000001 can stringify in exponential notation.
    if (value > 0 && value < 0.000001) {
      const decimal = value.toFixed(precision);
      if (Number(decimal) !== value) return null;
      value = decimal;
    } else value = String(value);
  }
  if (typeof value !== "string" || !/^\d{1,19}(?:\.\d{1,18})?$/.test(value))
    return null;
  const [whole, fraction = ""] = value.split(".");
  if (/[1-9]/.test(fraction.slice(precision))) return null;
  return BigInt(whole + fraction.slice(0, precision).padEnd(precision, "0"));
}

export function rankHolders(
  data: unknown,
  issued: string | number | null,
  precision: number | null,
) {
  if (!Array.isArray(data) || data.length > rankingLimit) return null;
  // Older listings can lack precision. Keep all supported decimal places.
  const decimals = precision ?? 18;
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) return null;
  const seen = new Set<string>();
  const rows: { account: string; balance: bigint | null }[] = [];
  let total = 0n;
  let complete = true;
  for (const row of data) {
    if (!Array.isArray(row)) return null;
    const [account, value] = row;
    if (
      typeof account !== "string" ||
      !/^(?!\.+$)[a-z0-9.]{1,13}$/.test(account) ||
      seen.has(account)
    )
      return null;
    seen.add(account);
    const balance = tokenUnits(value, decimals);
    if (balance === null) complete = false;
    else total += balance;
    rows.push({ account, balance });
  }
  if (complete) rows.sort((a, b) => Number(b.balance - a.balance));
  const supply = tokenUnits(issued, decimals);
  const valid = complete && supply !== null && supply > 0n && total <= supply;
  // Intl accepts decimal strings, including exponents, without losing units.
  const quantity = (units: bigint) => `${units}e-${decimals}`;
  const share = (units: bigint) => (Number(units) / Number(supply)) * 100;
  const holders: Holder[] = rows.map(({ account, balance }, index) => ({
    account,
    balance: balance === null ? null : quantity(balance),
    rank: complete ? index + 1 : null,
    share: valid ? share(balance) : null,
  }));
  if (!valid) return { holders, distribution: null };

  const top = (size: number) =>
    rows.slice(0, size).reduce((sum, row) => sum + row.balance, 0n);
  const groups = [1, 10, 100]
    .filter((size) => rows.length >= size)
    .map((size) => {
      const balance = top(size);
      return { size, balance: quantity(balance), share: share(balance) };
    });
  return {
    holders,
    distribution: {
      groups,
      issued: quantity(supply),
      coverage: share(total),
      remaining: share(supply - top(10)),
    },
  };
}
