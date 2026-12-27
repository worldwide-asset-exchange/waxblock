import { useQuery } from "@tanstack/react-query";
import { use, useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import Skeleton from "react-loading-skeleton";
import { Link, useNavigate, useParams } from "react-router";

import DisplayActionData from "../../app/components/blockchain/action/display-action-data";
import { TableHead } from "../../app/components/table-parts";
import JsonViewer from "../../app/components/ui/JsonViewer";
import config from "../../app/config";
import { WalletContext } from "../../app/contexts/wallet-context";
import { useTranslation } from "../../app/i18n";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import { formatTimestamp } from "../../app/utilities/date";
import { decodeProposal } from "../../app/utilities/multisig";

const Msig = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session, setMultisig, networkEndpoints } = wallet;
  const params = useParams();
  const navigate = useNavigate();
  const [approval, setApproval] = useState(null);

  const {
    data: approvals2,
    isError: approvalsLoadFailed,
    isLoading: isLoadingApprovals,
    refetch: retryApprovalsLoad,
  } = useQuery({
    queryKey: [`approvals2`, params.scope, params.name],

    queryFn: () =>
      BlockchainApiManager.getTableRows({
        code: "eosio.msig",
        scope: params.scope,
        table: "approvals2",
        limit: -1,
      }),
  });

  const {
    data: proposal,
    isError: proposalLoadFailed,
    isLoading: isLoadingProposal,
    refetch: retryProposalLoad,
  } = useQuery({
    queryKey: [`proposal`, params.scope, params.name],

    queryFn: () =>
      BlockchainApiManager.getTableRows({
        code: "eosio.msig",
        scope: params.scope,
        table: "proposal",
        limit: 1,
        lower_bound: params.name,
        key_type: "name",
      }),
  });

  const packedTransaction = proposal?.rows[0]?.packed_transaction;
  const rpcEndpoint =
    config.network_type === "localnet"
      ? config.endpoints.default
      : networkEndpoints.rpcEndpoint;
  const {
    data: transaction,
    isError: proposalDecodeFailed,
    isLoading: isDecodingProposal,
    refetch: retryProposalDecode,
  } = useQuery({
    queryKey: ["decodeProposal", rpcEndpoint, packedTransaction],
    enabled: !!packedTransaction,
    queryFn: () => decodeProposal(packedTransaction, rpcEndpoint),
  });

  useEffect(() => {
    if (approvals2 && approvals2.rows) {
      approvals2.rows.forEach((row) => {
        if (row.proposal_name === params.name) {
          setApproval(row);
        }
      });
    }
  }, [approvals2, params.name]);

  const approve = () => {
    wallet.submitTransaction({
      type: "approve",
      actions: [
        {
          account: "eosio.msig",
          name: "approve",
          data: {
            proposer: params.scope,
            proposal_name: params.name,
            level: {
              actor: session ? session.actor.toString() : null,
              permission: session ? session.permission.toString() : "active",
            },
          },
        },
      ],
    });
  };

  const execute = () => {
    wallet.submitTransaction({
      type: "execute",
      actions: [
        {
          account: "eosio.msig",
          name: "exec",
          data: {
            proposer: params.scope,
            proposal_name: params.name,
            executer: session ? session.actor.toString() : "",
          },
        },
      ],
    });
  };

  const cancel = () => {
    wallet.submitTransaction({
      type: "cancel",
      actions: [
        {
          account: "eosio.msig",
          name: "cancel",
          data: {
            proposer: params.scope,
            proposal_name: params.name,
            canceler: session ? session.actor.toString() : "",
          },
        },
      ],
    });
  };

  const copyAsMsig = () => {
    if (!transaction) return;

    setMultisig((multisig) => ({
      ...multisig,
      mode: true,
      walletTransaction: {
        type: "msig",
        requested_approvals: [
          ...approval.provided_approvals,
          ...approval.requested_approvals,
        ],
        actions: transaction.actions.map((action) => ({ ...action })),
      },
    }));

    navigate("/wallet/msig");
  };

  if (!params.name || !params.scope) {
    <h2>{t("msig.theMsigProposalDoesNotFound")}</h2>;
  }

  return (
    <>
      <Helmet>
        <title>{t("msig.msigBlockWaxExplorer")}</title>
      </Helmet>

      <ProposalError
        approvalsLoadFailed={approvalsLoadFailed}
        proposalLoadFailed={proposalLoadFailed}
        proposalDecodeFailed={proposalDecodeFailed}
        retryApprovalsLoad={retryApprovalsLoad}
        retryProposalLoad={retryProposalLoad}
        retryProposalDecode={retryProposalDecode}
      />

      {approvals2 && !approval ? (
        <div className="block_detail_sec">
          <div className="cont_sec acc_sec">
            <h3>
              {t("msig.missingProposal", {
                name: params.name,
                scope: params.scope,
              })}
            </h3>
          </div>
        </div>
      ) : null}

      {approvals2 && approval ? (
        <>
          <ProposalSummary
            params={params}
            approval={approval}
            approve={approve}
            execute={execute}
            session={session}
            cancel={cancel}
            transaction={transaction}
            copyAsMsig={copyAsMsig}
          />
          <ProposalActions
            transaction={transaction}
            isLoadingProposal={isLoadingProposal}
            isDecodingProposal={isDecodingProposal}
          />
          <div className="cont_sec tab_sec block_detail">
            <ul className="tabbbing">
              <li className="active">
                <a href="#requestedApprovals">{t("msig.requestedApprovals")}</a>
              </li>
              <li>
                <a href="#raw">{t("msig.msigRaw")}</a>
              </li>
            </ul>
            <div
              className="tab requestedApprovals active"
              id="requestedApprovals"
            >
              <table>
                <TableHead
                  columns={[
                    "#",
                    t("common.actor"),
                    t("common.permission"),
                    t("common.status"),
                  ]}
                />
                <tbody>
                  {approval &&
                    [
                      ...approval.provided_approvals,
                      ...approval.requested_approvals,
                    ].map((all_approval, index) => (
                      <tr
                        key={`${all_approval.level.actor}@${all_approval.level.permission}`}
                      >
                        <td>{index + 1}</td>
                        <td>{all_approval.level.actor}</td>
                        <td>{all_approval.level.permission}</td>
                        <td>
                          {all_approval.time === "1970-01-01T00:00:00.000" ? (
                            <span className="type">{t("msig.pending")}</span>
                          ) : (
                            <span className="type">{t("msig.approved")}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div className="tab raw" id="raw">
              <JsonViewer value={transaction ?? {}} />
            </div>
          </div>
        </>
      ) : null}

      {isLoadingApprovals ? (
        <>
          <Skeleton style={{ marginBottom: "30px" }} />
        </>
      ) : null}
    </>
  );
};

export default Msig;

function ProposalSummary({
  params,
  approval,
  approve,
  execute,
  session,
  cancel,
  transaction,
  copyAsMsig,
}) {
  const { t } = useTranslation();

  return (
    <div className="block_detail_sec">
      <div className="cont_sec acc_sec">
        <h2>{t("msig.msigDetails")}</h2>
        <div className="util_box">
          <div className="util_block">
            <div className="performance_box">
              <ul className="performance">
                <li>
                  {params.scope}
                  <span>{t("common.proposer")}</span>
                </li>
                <li>
                  {params.name}
                  <span>{t("msig.proposalName")}</span>
                </li>
                <li>
                  {approval ? (
                    <>
                      {approval.provided_approvals.length}/
                      {
                        [
                          ...approval.provided_approvals,
                          ...approval.requested_approvals,
                        ].length
                      }
                    </>
                  ) : (
                    <Skeleton />
                  )}
                  <span>{t("msig.approvalStatus")}</span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              className="more_btn"
              style={{ display: "inline-block" }}
              onClick={approve}
            >
              {t("msig.approve")}
            </button>
            <button
              type="button"
              className="more_btn"
              style={{ display: "inline-block", marginLeft: "10px" }}
              onClick={execute}
            >
              {t("msig.execute")}
            </button>
            {session && session.actor.toString() === params.scope ? (
              <button
                type="button"
                className="more_btn"
                style={{
                  display: "inline-block",
                  marginLeft: "10px",
                  background: "#f00",
                }}
                onClick={cancel}
              >
                {t("common.cancel")}
              </button>
            ) : null}
            {transaction ? (
              <button
                type="button"
                className="more_btn"
                style={{ display: "inline-block", marginLeft: "10px" }}
                onClick={copyAsMsig}
              >
                {t("msig.copy")}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function ProposalActions({
  transaction,
  isLoadingProposal,
  isDecodingProposal,
}) {
  const { t } = useTranslation();

  return (
    <div className="cont_sec tab_sec">
      <h2 style={{ paddingBottom: "10px" }}>{t("msig.multisigTx")}</h2>

      <h4>
        {t("msig.expiration")}{" "}
        {transaction
          ? formatTimestamp(transaction.expiration, "MMM dd yyyy, HH:mm:ss")
          : null}
      </h4>
      <br />
      <div className="tab active">
        <table>
          <thead>
            <tr>
              <th style={{ width: "20%" }}>{t("common.authorization")}</th>
              <th style={{ width: "20%" }}>{t("common.action")}</th>
              <th style={{ width: "60%" }}>{t("common.data")}</th>
            </tr>
          </thead>
          <tbody>
            {(isLoadingProposal || isDecodingProposal) &&
              [1, 2, 3, 4, 5].map((slot) => (
                <tr key={slot}>
                  <td style={{ width: "20%" }}>
                    <Skeleton />
                  </td>
                  <td style={{ width: "20%" }}>
                    <Skeleton />
                  </td>
                  <td style={{ width: "60%" }}>
                    <Skeleton />
                  </td>
                </tr>
              ))}
            {transaction &&
              Array.from(transaction.actions.entries()).map(
                ([ordinal, action]) => (
                  <tr key={ordinal}>
                    <td style={{ width: "20%", whiteSpace: "nowrap" }}>
                      {action.authorization.map((authorization) => (
                        <div
                          key={`${authorization.actor}@${authorization.permission}`}
                          style={{ marginBottom: "5px" }}
                        >
                          <Link to={`/account/${authorization.actor}`}>
                            <span className="type">{authorization.actor}</span>
                          </Link>
                          &nbsp;
                          <span className="type">
                            {authorization.permission}
                          </span>
                        </div>
                      ))}
                    </td>
                    <td style={{ width: "20%", whiteSpace: "nowrap" }}>
                      <Link to={`/account/${action.account}`}>
                        <span className="type">{action.account}</span>
                      </Link>
                      &nbsp;
                      <span className="type">{action.name}</span>
                    </td>
                    <td style={{ width: "60%" /*,wordBreak:'break-all'*/ }}>
                      <DisplayActionData
                        action={action}
                        //account_name={params.account}
                      />
                      {/* <br/>
                    {JSON.stringify(action.action_trace.act.data)} */}
                    </td>
                  </tr>
                ),
              )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ProposalError({
  approvalsLoadFailed,
  proposalLoadFailed,
  proposalDecodeFailed,
  retryApprovalsLoad,
  retryProposalLoad,
  retryProposalDecode,
}) {
  const { t } = useTranslation();

  return (
    <>
      {approvalsLoadFailed || proposalLoadFailed || proposalDecodeFailed ? (
        <p className="cont_sec" role="alert">
          {proposalLoadFailed
            ? t("msig.unableToLoadThisProposal")
            : proposalDecodeFailed
              ? t("msig.unableToDecodeThisProposal")
              : t("msig.unableToLoadTheProposalApprovals")}{" "}
          <button
            type="button"
            onClick={() => {
              if (approvalsLoadFailed) void retryApprovalsLoad();
              if (proposalLoadFailed) void retryProposalLoad();
              if (proposalDecodeFailed) void retryProposalDecode();
            }}
          >
            {t("common.retry")}
          </button>
        </p>
      ) : null}
    </>
  );
}
