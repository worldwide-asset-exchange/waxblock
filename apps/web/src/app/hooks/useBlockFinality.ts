import { useQuery } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";

import config from "../config";
import { translate } from "../i18n";
import BlockchainApiManager from "../services/blockchainApiManager";
import { chainInteger } from "../types/blockchain";
import { diffSeconds } from "../utilities/date";

const blockHeight = (value: unknown) => Math.max(0, chainInteger(value) ?? 0);

// One chain snapshot covers every visible row, including duplicate actions.
const useBlockFinality = (blockNumbers: unknown[]) => {
  const heights = blockNumbers.map(blockHeight);
  const highest = Math.max(0, ...heights);
  const chainId = config.chain_id;
  const network = config.network;
  const { data, isError, isLoading, isStale, refetch } = useQuery({
    queryKey: ["blockFinality", network, chainId],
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
        !Number.isFinite(age)
      ) {
        return null;
      }
      // Clock skew or a lagging node can't undo an already final height.
      return {
        lib,
        head,
        checkedThrough: Math.max(head, highest),
        delayed: Math.abs(age) > 15,
      };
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

  // A new height can outrun a fresh snapshot. Once checked, a lagging
  // head stays unavailable through background polls.
  const checkedThrough = isError ? undefined : data?.checkedThrough;
  const checkHead = useEffectEvent((height: number) => {
    if (checkedThrough !== undefined && height > checkedThrough)
      void refetch({ cancelRefetch: false });
  });
  useEffect(() => {
    checkHead(highest);
  }, [checkedThrough, highest]);

  return heights.map((height) => {
    if (
      height &&
      (isLoading || (checkedThrough !== undefined && height > checkedThrough))
    )
      return "Checking finality";
    if (!height || !data || isError || height > data.head)
      return "Finality unavailable";
    if (height <= data.lib) return "Irreversible";
    return isStale || data.delayed
      ? "Finality unavailable"
      : "Pending irreversibility";
  });
};

export function finalityLabel(
  status: ReturnType<typeof useBlockFinality>[number],
) {
  switch (status) {
    case "Checking finality":
      return translate("blockchain.checkingFinality");
    case "Finality unavailable":
      return translate("blockchain.finalityUnavailable");
    case "Irreversible":
      return translate("blockchain.irreversible");
    case "Pending irreversibility":
      return translate("blockchain.pendingIrreversibility");
  }
}
export default useBlockFinality;
