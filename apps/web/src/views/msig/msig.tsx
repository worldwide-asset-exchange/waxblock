import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { Serializer } from "@wharfkit/antelope";
import { use, useState } from "react";
import { Helmet } from "react-helmet-async";
import Skeleton from "react-loading-skeleton";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import { Fact } from "../../app/components/blockchain/detail-summary";
import JsonViewer from "../../app/components/ui/JsonViewer";
import config from "../../app/config";
import { WalletContext } from "../../app/contexts/wallet-context";
import { numberLocale, useTranslation } from "../../app/i18n";
import { dateToISO, formatTimestamp } from "../../app/utilities/date";
import { decodeProposal } from "../../app/utilities/multisig";
import TransactionActions from "../transaction/components/transaction-actions";
import Expiration from "./expiration";
import HistoricalProposal from "./historical-proposal";
import ProposalResults from "./proposal-results";
import { getApprovals, getProposal, isName } from "./proposals";

import "./msig.css";

type Approvals = NonNullable<Awaited<ReturnType<typeof getApprovals>>>;
type Proposal = NonNullable<Awaited<ReturnType<typeof getProposal>>>;
type Decoded = Awaited<ReturnType<typeof decodeProposal>>;
type Identity = { scope: string; name: string };

export default function Msig() {
  const { t } = useTranslation();
  const { scope, name } = useParams();
  const [search] = useSearchParams();
  if (!isName(scope) || !isName(name))
    return (
      <section className="cont_sec chain-summary msig-panel">
        <Link to="/msig">{t("navigation.msigExplorer")}</Link>
        <p role="alert">{t("msig.invalidName")}</p>
      </section>
    );
  if (search.has("event"))
    return (
      <HistoricalProposal
        scope={scope}
        name={name}
        event={search.get("event")}
      />
    );
  return <ProposalDetail key={scope + "/" + name} scope={scope} name={name} />;
}

function ProposalDetail({ scope, name }: Identity) {
  const { t } = useTranslation();
  const { networkEndpoints } = use(WalletContext);
  const endpoint =
    config.network_type === "localnet"
      ? config.endpoints.default
      : networkEndpoints.rpcEndpoint;
  const proposal = useQuery({
    queryKey: ["proposal", endpoint, scope, name],
    queryFn: ({ signal }) => getProposal(scope, name, signal),
  });
  const approvals = useQuery({
    queryKey: ["approvals2", endpoint, scope, name],
    queryFn: ({ signal }) => getApprovals(scope, name, signal),
  });
  const packed = proposal.data?.packed;
  const transaction = proposal.data?.transaction;
  const decoded = useQuery({
    queryKey: ["decodeProposal", endpoint, packed],
    enabled: !!transaction,
    queryFn: () => decodeProposal(transaction, endpoint),
  });
  const expiration = transaction?.expiration.toDate();
  const missing = proposal.data === null && !proposal.isError;

  return (
    <>
      <Helmet>
        <title>
          {name} | {scope} | {t("msig.msigBlockWaxExplorer")}
        </title>
      </Helmet>
      <section className="cont_sec chain-summary msig-panel">
        <div className="chain-heading">
          <Link to="/msig">{t("navigation.msigExplorer")}</Link>
          <Link to={"/msig/" + scope}>{t("msig.byProposer", { scope })}</Link>
        </div>
        <h1>{name}</h1>
        {missing ? (
          <>
            <p role="status">{t("msig.missingProposal", { scope, name })}</p>
            <p>
              {t("msig.historyCoverage")} {t("msig.historyHint")}
            </p>
            <ProposalResults status="history" scope={scope} name={name} />
          </>
        ) : (
          <>
            <dl className="chain-facts">
              <Fact label={t("common.proposer")}>
                <Link to={"/account/" + scope}>{scope}</Link>
              </Fact>
              <Fact label={t("msig.expires")}>
                {expiration && <Expiration date={expiration} />}
              </Fact>
              <Fact label={t("msig.provided")}>
                {approvals.data?.provided_approvals.length.toLocaleString(
                  numberLocale,
                )}
              </Fact>
              <Fact label={t("msig.requested")}>
                {approvals.data?.requested_approvals.length.toLocaleString(
                  numberLocale,
                )}
              </Fact>
            </dl>
            <ProposalStatus
              proposal={proposal}
              approvals={approvals}
              decoded={decoded}
            />
            {approvals.data && <ApprovalLists approval={approvals.data} />}
          </>
        )}
      </section>
      {proposal.data && (
        <ProposalTransaction
          proposal={proposal.data}
          decoded={decoded}
          approvals={approvals.data}
        />
      )}
      {proposal.data &&
        approvals.data &&
        !proposal.isError &&
        !approvals.isError && (
          <ProposalWallet
            params={{ scope, name }}
            approval={approvals.data}
            transaction={decoded.data}
          />
        )}
    </>
  );
}

function ProposalTransaction({
  proposal,
  decoded,
  approvals,
}: {
  proposal: Proposal;
  decoded: UseQueryResult<Decoded>;
  approvals?: Approvals;
}) {
  const { t } = useTranslation();
  const [raw, setRaw] = useState(false);
  const { packed, transaction } = proposal;
  return (
    <section className="cont_sec chain-summary msig-panel">
      <h2>{t("msig.multisigTx")}</h2>
      {decoded.isLoading && <Skeleton count={3} />}
      {decoded.data && <TransactionActions actions={decoded.data.actions} />}
      {decoded.isError && transaction && (
        <JsonViewer value={Serializer.objectify(transaction)} />
      )}
      <details onToggle={(event) => setRaw(event.currentTarget.open)}>
        <summary>{t("msig.msigRaw")}</summary>
        {raw && (
          <JsonViewer
            value={{
              packed_transaction: packed,
              transaction: decoded.data,
              approvals,
            }}
          />
        )}
      </details>
    </section>
  );
}

function ProposalStatus({
  proposal,
  approvals,
  decoded,
}: {
  proposal: UseQueryResult<Proposal | null>;
  approvals: UseQueryResult<Approvals | null>;
  decoded: UseQueryResult<Decoded>;
}) {
  const { t } = useTranslation();
  const errors = [];
  if (proposal.isError)
    errors.push({
      message: t("msig.unableToLoadThisProposal"),
      retry: proposal.refetch,
    });
  if (approvals.isError || (proposal.data && approvals.data === null))
    errors.push({
      message: t("msig.unableToLoadTheProposalApprovals"),
      retry: approvals.refetch,
    });
  if (decoded.isError || (proposal.data && !proposal.data.transaction))
    errors.push({
      message: t("msig.unableToDecodeThisProposal"),
      retry: decoded.isError ? decoded.refetch : proposal.refetch,
    });
  return (
    <>
      {[proposal, approvals, decoded].some((query) => query.isPaused) && (
        <p role="status">{t("msig.paused")}</p>
      )}
      {(proposal.isLoading || approvals.isLoading) && <Skeleton />}
      {errors.length > 0 && (
        <div role="alert">
          {errors.map(({ message }) => (
            <p key={message}>{message}</p>
          ))}
          <button
            type="button"
            className="chain-button"
            onClick={() => {
              for (const { retry } of errors) void retry();
            }}
          >
            {t("common.retry")}
          </button>
        </div>
      )}
    </>
  );
}

function ApprovalLists({ approval }: { approval: Approvals }) {
  const { t } = useTranslation();
  return (
    <div className="chain-metrics">
      <p>{t("msig.authority")}</p>
      <div className="msig-approvals">
        {(["provided_approvals", "requested_approvals"] as const).map(
          (group) => (
            <section key={group}>
              <h2>
                {group === "provided_approvals"
                  ? t("msig.provided")
                  : t("msig.requested")}
              </h2>
              {!approval[group].length && <p>{t("common.none")}</p>}
              <ul>
                {approval[group].map(
                  ({ level: { actor, permission }, time }) => (
                    <li key={actor + "@" + permission}>
                      <span>
                        <Link to={"/account/" + actor}>{actor}</Link>@
                        {permission}
                      </span>
                      {group === "provided_approvals" && time && (
                        <time dateTime={dateToISO(time)}>
                          {formatTimestamp(time, "PPpp 'UTC'", true)}
                        </time>
                      )}
                    </li>
                  ),
                )}
              </ul>
            </section>
          ),
        )}
      </div>
    </div>
  );
}

function ProposalWallet({
  params,
  approval,
  transaction,
}: {
  params: Identity;
  approval: Approvals;
  transaction?: Decoded;
}) {
  const { t } = useTranslation();
  const wallet = use(WalletContext);
  const { session, setMultisig } = wallet;
  const navigate = useNavigate();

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

  return (
    <section className="cont_sec chain-summary">
      <h2>{t("msig.walletActions")}</h2>
      <div className="chain-id">
        <button type="button" className="chain-button" onClick={approve}>
          {t("msig.approve")}
        </button>
        <button type="button" className="chain-button" onClick={execute}>
          {t("msig.execute")}
        </button>
        {session?.actor.toString() === params.scope && (
          <button type="button" className="chain-button" onClick={cancel}>
            {t("common.cancel")}
          </button>
        )}
        {transaction && (
          <button type="button" className="chain-button" onClick={copyAsMsig}>
            {t("msig.copy")}
          </button>
        )}
      </div>
    </section>
  );
}
