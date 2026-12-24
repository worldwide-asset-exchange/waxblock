import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import {
  TableHead,
  LoadingRows,
} from "../../../../../app/components/table-parts";
import config from "../../../../../app/config";
import BlockchainApiManager from "../../../../../app/services/blockchainApiManager";
import { tokenFormat } from "../../../../../app/utilities/format";

const TopStake = () => {
  const { error, data: topStakeHolders } = useQuery({
    queryKey: [`topStakeHolders`],
    queryFn: () => BlockchainApiManager.getTopStakeHolders(),
  });

  if (error) {
    return (
      <>
        <p>Error fetching</p>
      </>
    );
  }

  // if (isLoading) {
  //   return (
  //     <>
  //       <p>Loading...</p>
  //     </>
  //   );
  // }

  return (
    <>
      <table>
        <TableHead
          columns={["Rank", "Account", "CPU WAX", "NET WAX", "Total WAX"]}
        />
        <tbody>
          {!topStakeHolders && <LoadingRows columns={5} />}
          {topStakeHolders &&
            topStakeHolders
              .filter(
                (topStakeHolder) =>
                  !["eosio.reserv"].includes(topStakeHolder[0]),
              )
              .map((topStakeHolder, index) => (
                <tr key={topStakeHolder[0]}>
                  <td>{index + 1}</td>
                  <td>
                    <Link to={`/account/${topStakeHolder[0]}`}>
                      {topStakeHolder[0]}
                    </Link>
                  </td>
                  <td>
                    {tokenFormat(
                      topStakeHolder[1] / Math.pow(10, config.token_precision),
                      0,
                    )}
                  </td>
                  <td>
                    {tokenFormat(
                      topStakeHolder[2] / Math.pow(10, config.token_precision),
                      0,
                    )}
                  </td>
                  <td>
                    {tokenFormat(
                      topStakeHolder[1] / Math.pow(10, config.token_precision) +
                        topStakeHolder[2] /
                          Math.pow(10, config.token_precision),
                      0,
                    )}
                  </td>
                </tr>
              ))}
        </tbody>
      </table>
    </>
  );
};

export default TopStake;
