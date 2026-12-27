import { translate } from "../i18n";
import { currencyFormat } from "./format";

// Older providers use zero when a market has no quote.
export const positivePrice = (value: unknown) => {
  const price = typeof value === "string" ? Number(value) : value;
  return typeof price === "number" && Number.isFinite(price) && price > 0
    ? price
    : undefined;
};

export const formatUsdBalance = (amount: number, price?: number | null) => {
  const quote = positivePrice(price);
  if (!quote || !Number.isFinite(amount * quote))
    return translate("common.usdUnavailable");
  return `$${currencyFormat(amount * quote)}`;
};
