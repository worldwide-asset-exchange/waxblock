import config from "../../../app/config";
import { numberFormatter } from "../../../app/i18n";

const precision = config.token_precision;
const short = numberFormatter({ maximumFractionDigits: precision });
const exact = numberFormatter({
  minimumFractionDigits: precision,
  maximumFractionDigits: precision,
});

export function formatUnits(units: bigint, signed = false, full = false) {
  const digits = (units < 0n ? -units : units)
    .toString()
    .padStart(precision + 1, "0");
  // Passing the decimal string to Intl preserves low digits even for large balances.
  const decimal = `${units < 0n ? "-" : ""}${digits.slice(0, -precision)}.${digits.slice(-precision)}`;
  return (
    (signed && units > 0n ? "+" : "") +
    (full ? exact : short).format(decimal as `${number}`)
  );
}

export const share = numberFormatter({
  style: "percent",
  maximumFractionDigits: 1,
});
