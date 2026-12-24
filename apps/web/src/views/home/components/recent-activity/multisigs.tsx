import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";

import { LoadingRows } from "../../../../app/components/table-parts";
import BlockchainApiManager from "../../../../app/services/blockchainApiManager";

function Proposals({ scope, count }: { scope: string; count: number }) {
  const navigate = useNavigate();

  const { data, isFetching, refetch } = useQuery({
    queryKey: ["msigApprovals", scope],
    enabled: false,
    queryFn: () =>
      BlockchainApiManager.getTableRows({
        code: "eosio.msig",
        scope,
        table: "approvals2",
        limit: -1,
      }),
  });
  if (isFetching) return <span className="type">Loading proposals...</span>;
  if (count > 1 && data?.rows?.length)
    return data.rows.map(({ proposal_name }) => (
      <Link
        to={`/msig/${scope}/${proposal_name}`}
        key={proposal_name}
        style={{ display: "block" }}
      >
        {proposal_name}
      </Link>
    ));
  return (
    <button
      type="button"
      className="type"
      onClick={async () => {
        const result = await refetch();
        if (count === 1 && result.isSuccess && result.data?.rows?.length)
          void navigate(`/msig/${scope}/${result.data.rows[0].proposal_name}`);
      }}
    >
      {count > 1 ? "Show Proposals" : "Open Proposal"}
    </button>
  );
}
const Multisigs = () => {
  const { error, data: msigProposals } = useQuery({
    queryKey: [`msigProposals`],

    queryFn: () =>
      BlockchainApiManager.getTableByScope({
        code: "eosio.msig",
        table: "proposal",
        limit: -1,
        lower_bound: "",
      }),
  });

  if (error) {
    return (
      <>
        <p>Error fetching</p>
      </>
    );
  }

  return (
    <>
      <table>
        <thead>
          <tr>
            <th>Proposer</th>
            <th># of Proposals</th>
            <th>Proposal</th>
          </tr>
        </thead>
        <tbody>
          {!msigProposals && <LoadingRows columns={3} />}
          {msigProposals &&
            msigProposals.rows.map((msigProposal) => (
              <tr key={msigProposal.scope}>
                <td>
                  <Link to={`/account/${msigProposal.scope}`}>
                    {msigProposal.scope}
                  </Link>
                </td>
                <td> {msigProposal.count} </td>
                <td>
                  <Proposals
                    scope={msigProposal.scope}
                    count={msigProposal.count}
                  />
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </>
  );
};

export default Multisigs;
