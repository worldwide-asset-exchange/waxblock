import { useQuery } from "@tanstack/react-query";

import BlockchainApiManager from "../../../../../app/services/blockchainApiManager";
import { bytesFormat } from "../../../../../app/utilities/format";
import Ranking from "./ranking";

const TopRam = () => {
  const { error, data: topRamHolders } = useQuery({
    queryKey: [`topRamHolders`],
    queryFn: () => BlockchainApiManager.getTopRamHolders(),
  });

  if (error) return <p>Error fetching</p>;
  return (
    <Ranking
      rows={topRamHolders}
      label="Total RAM"
      format={(value) => bytesFormat(value, 2)}
    />
  );
};
export default TopRam;
