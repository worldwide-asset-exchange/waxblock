import { useQuery } from "@tanstack/react-query";

import config from "../config";
import BlockchainApiManager from "../services/blockchainApiManager";
import type { RammarketTableResponse } from "../types/blockchain";

export function useRamMarket(endpoint: string, live = false) {
  return useQuery<RammarketTableResponse>({
    queryKey: ["rammarket", config.chain_id, endpoint],
    enabled: !!endpoint,
    queryFn: ({ signal }) =>
      BlockchainApiManager.getTableRows(
        { code: "eosio", scope: "eosio", table: "rammarket", limit: 1 },
        signal,
      ),
    staleTime: 30_000,
    refetchInterval: live ? 30_000 : false,
    refetchOnWindowFocus: live,
  });
}
