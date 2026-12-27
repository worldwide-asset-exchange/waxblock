import config from "../config";
import { isSystemToken } from "../utilities/tokens";
import FetchManager from "./fetchManager";

type InventoryPrice = {
  token_contract: string;
  token_symbol: string;
  token_precision: number;
  suggested_median?: string;
};

export async function getNftInventoryPrices(
  account: string,
  signal: AbortSignal,
) {
  const response = await FetchManager.get(config.endpoints.nfts.atomicassets, {
    path: `/atomicmarket/v1/prices/inventory/${encodeURIComponent(account)}`,
    params: { symbol: config.token_symbol },
    signal,
    singleEndpoint: true,
  });
  // AtomicMarket already totals the owner's holdings by collection, in token units.
  const totals = new Map<string, bigint>();
  for (const { collection, prices } of response.data.collections) {
    const name = collection?.collection_name;
    const amount = prices?.find(
      (price: InventoryPrice) =>
        isSystemToken(price.token_contract, price.token_symbol) &&
        price.token_precision === config.token_precision,
    )?.suggested_median;
    if (name && typeof amount === "string" && /^\d+$/.test(amount))
      totals.set(name, BigInt(amount));
  }
  return totals;
}
