import { useQuery } from "@tanstack/react-query";

import BlockchainApiManager from "../../../../../app/services/blockchainApiManager";
import { tokenFormat } from "../../../../../app/utilities/format";
import Ranking from "./ranking";

const TopHolders = () => {
  const { error, data: topHolders } = useQuery({
    queryKey: [`topHolders`],
    queryFn: () => BlockchainApiManager.getTopHolders(),
  });

  if (error) return <p>Error fetching</p>;
  return (
    <Ranking
      rows={topHolders}
      label="Total WAX"
      format={(value) => tokenFormat(value, 0)}
    />
  );
};
export default TopHolders;
