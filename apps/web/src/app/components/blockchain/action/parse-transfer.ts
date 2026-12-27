import { translate } from "../../../i18n";

export function parseTransfer(account: string, data: Record<string, unknown>) {
  const {
    from,
    to,
    quantity,
    amount,
    symbol,
    memo,
    asset_ids,
    assetids,
    ...extra
  } = data;
  const ids = asset_ids ?? (account === "simpleassets" ? assetids : undefined);
  const assets =
    Array.isArray(ids) &&
    ids.length &&
    ids.every((id) =>
      typeof id === "string"
        ? /^\d+$/.test(id)
        : Number.isSafeInteger(id) && id >= 0,
    )
      ? ids
      : null;
  const value =
    typeof quantity === "string" && quantity.trim()
      ? quantity
      : (typeof amount === "number" || typeof amount === "string") &&
          typeof symbol === "string"
        ? `${amount} ${symbol}`
        : null;

  // A custom contract can use the name "transfer" for an unrelated payload.
  if (
    typeof from !== "string" ||
    !from ||
    typeof to !== "string" ||
    !to ||
    Boolean(assets) === Boolean(value) ||
    (memo != null && typeof memo !== "string")
  ) {
    return null;
  }

  return {
    account,
    from,
    to,
    assets,
    memo,
    extra,
    quantity: assets
      ? translate("blockchain.nftCount", { count: assets.length })
      : value,
  };
}

export type Transfer = NonNullable<ReturnType<typeof parseTransfer>>;
