import { useQuery } from "@tanstack/react-query";
import config from "../config";
import BlockchainApiManager from "../services/blockchainApiManager";
import { chainInteger } from "../types/blockchain";
import { diffSeconds } from "../utilities/date";

const blockHeight = (value: unknown) => Math.max(0, chainInteger(value) ?? 0);

// One chain snapshot covers every visible row, including duplicate actions.
const useBlockFinality = (blockNumbers: unknown[]) => {
  const heights = blockNumbers.map(blockHeight);
  const highest = Math.max(0, ...heights);
  const chainId = config.chain_id;
  const { data, isError, isLoading, isStale } = useQuery({
    queryKey: ["blockFinality", config.network, chainId],
    enabled: highest > 0 && !!chainId,
    queryFn: async () => {
      const info = await BlockchainApiManager.getInfo();
      const lib = blockHeight(info?.last_irreversible_block_num);
      const head = blockHeight(info?.head_block_num);
      const age =
        typeof info?.head_block_time === "string"
          ? diffSeconds(info.head_block_time)
          : NaN;
      if (
        info?.chain_id !== chainId ||
        !lib ||
        head < lib ||
        !Number.isFinite(age) ||
        Math.abs(age) > 15
      ) {
        return null;
      }
      return { lib, head };
    },
    // A verified irreversible block stays final. Pending observations expire
    // even when the tab was hidden or a provider is slow to respond.
    staleTime: ({ state }) =>
      state.data && state.data.lib >= highest ? Infinity : 15_000,
    refetchOnWindowFocus: true,
    refetchInterval: ({ state }) => {
      if (state.status === "error" || !state.data) return 15_000;
      return state.data.lib >= highest ? false : 5_000;
    },
  });

  return heights.map((height) => {
    if (height && isLoading) return "Checking finality";
    if (!height || !data || isError || height > data.head)
      return "Finality unavailable";
    if (height <= data.lib) return "Irreversible";
    return isStale ? "Finality unavailable" : "Pending irreversibility";
  });
};

export default useBlockFinality;
