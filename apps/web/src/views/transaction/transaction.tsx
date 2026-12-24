import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import { Helmet } from "react-helmet-async";
import { useQuery } from "@tanstack/react-query";
import {
  DetailSummary,
  Fact,
  LookupState,
} from "../../app/components/blockchain/detail-summary";
import TransferSummary from "./components/transfer-summary";

import { WalletContext } from "../../app/contexts/wallet-context";
import { useContext, useEffect, useState } from "react";
import DisplayActionData from "../../app/components/blockchain/action/display-action-data";
import { diffSeconds } from "../../app/utilities/date";
import TransactionTraces from "./components/transaction-traces";
import JsonViewer from "../../app/components/ui/JsonViewer";

const Transaction = () => {
  const [now, setNow] = useState(() => new Date());
  const wallet = useContext(WalletContext);
  const { setMultisig } = wallet;
  const params = useParams();
  const navigate = useNavigate();

  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "actions";

  const {
    isPending,
    refetch,
    error,
    data: transaction,
  } = useQuery({
    queryKey: [`transaction`, params.id],
    enabled: Boolean(params.id),
    queryFn: () => BlockchainApiManager.getTransaction(params.id),
  });

  const transactionTraces = transaction?.traces ?? [];

  useEffect(() => {
    const intervalId = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(intervalId);
  }, []);

  const elapsedSeconds = transaction?.block_time
    ? diffSeconds(transaction.block_time, now)
    : null;
  const isPendingIrreversibility =
    elapsedSeconds !== null && elapsedSeconds <= 180;
  const timeLeft = isPendingIrreversibility
    ? Math.max(0, 180 - elapsedSeconds)
    : null;

  if (!params.id || !transaction) {
    return (
      <LookupState
        kind="Transaction"
        id={params.id}
        error={error}
        loading={isPending}
        retry={refetch}
      />
    );
  }

  const actions = transaction.trx.trx.actions;
  const { status, cpu_usage_us, net_usage_words } = transaction.trx.receipt;
  const ramDeltas = transactionTraces.flatMap(
    (trace) => trace.account_ram_deltas ?? [],
  );

  const copyAsMsig = () => {
    setMultisig((multisig) => ({
      ...multisig,
      mode: true,
      walletTransaction: { type: "msig", actions: [...actions] },
    }));
    navigate("/wallet/msig");
  };

  return (
    <>
      <Helmet>
        <title>{params.id} | Transaction - WAX Explorer</title>
      </Helmet>
      <DetailSummary
        kind="Transaction"
        title="Transaction"
        id={transaction.id}
        timestamp={transaction.block_time}
        metrics={
          <>
            <Fact label="CPU usage">
              {cpu_usage_us != null ? `${cpu_usage_us} µs` : null}
            </Fact>
            <Fact label="NET usage">
              {net_usage_words != null ? `${net_usage_words * 8} bytes` : null}
            </Fact>
            <Fact label="Actions">{actions.length}</Fact>
            <Fact label="Traces">{transactionTraces.length}</Fact>
          </>
        }
      >
        <dl className="chain-facts">
          <Fact label="Execution">
            {status === "executed" ? (
              <span className="chain-success">Executed</span>
            ) : status === "unknown" || !status ? (
              "Unknown"
            ) : (
              <span className="chain-failure">
                {status[0].toUpperCase() + status.slice(1).replace(/_/g, " ")}
              </span>
            )}
          </Fact>
          <Fact label="Finality">
            {!Number.isFinite(elapsedSeconds)
              ? "Unknown"
              : isPendingIrreversibility
                ? `Pending (${timeLeft}s)`
                : "Irreversible"}
          </Fact>
          <Fact label="Block">
            {transaction.block_num ? (
              <Link to={`/block/${transaction.block_num}`}>
                {transaction.block_num.toLocaleString()}
              </Link>
            ) : null}
          </Fact>
        </dl>
        <TransferSummary
          actions={
            transactionTraces.length
              ? transactionTraces.map((trace) => trace.act)
              : actions
          }
        />
      </DetailSummary>
      <div className="cont_sec tab_sec block_detail">
        <div className="chain-heading">
          <h2>Transaction details</h2>
          {actions.length > 0 && (
            <button type="button" className="chain-button" onClick={copyAsMsig}>
              Copy as MSIG
            </button>
          )}
        </div>
        <ul className="tabbbing">
          <li className={`${activeTab === "actions" ? "active" : ""}`}>
            <a
              href="#actions"
              onClick={() => setSearchParams({ tab: "actions" })}
            >
              Actions
            </a>
          </li>
          <li className={`${activeTab === "traces" ? "active" : ""}`}>
            <a
              href="#traces"
              onClick={() => setSearchParams({ tab: "traces" })}
            >
              Traces
            </a>
          </li>
          <li className={`${activeTab === "ram" ? "active" : ""}`}>
            <a href="#ram" onClick={() => setSearchParams({ tab: "ram" })}>
              RAM Deltas
            </a>
          </li>
          <li className={`${activeTab === "raw" ? "active" : ""}`}>
            <a href="#raw" onClick={() => setSearchParams({ tab: "raw" })}>
              Raw
            </a>
          </li>
        </ul>
        <div
          className={`tab actions ${activeTab === "actions" ? "active" : ""}`}
          id="actions"
        >
          <table>
            <thead>
              <tr>
                <th style={{ width: "10%" }}>Contract</th>
                <th style={{ width: "10%" }}>Name</th>
                <th style={{ width: "15%" }}>Authorization</th>
                <th style={{ width: "65%" }}>Data</th>
              </tr>
            </thead>
            <tbody>
              {actions.map((action, index) => (
                <tr key={index}>
                  <td style={{ width: "10%" }}>
                    <Link to={`/account/${action.account}`}>
                      {action.account}
                    </Link>
                  </td>
                  <td style={{ width: "10%" }}>{action.name}</td>
                  <td style={{ width: "15%" }}>
                    {action.authorization?.map((authorization) => (
                      <div
                        key={`${authorization.actor}@${authorization.permission}`}
                        style={{ paddingBottom: "5px" }}
                      >
                        <Link
                          to={`/account/${authorization.actor}`}
                          className="btn btn-primary btn-sm"
                        >
                          <span className="type"> {authorization.actor}</span>
                        </Link>
                        &nbsp;
                        <span className="type">{authorization.permission}</span>
                      </div>
                    ))}
                  </td>
                  <td style={{ width: "65%" /*wordBreak:'break-all'*/ }}>
                    {action.data ? (
                      <DisplayActionData action={action} />
                    ) : (
                      "Unavailable"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div
          className={`tab traces ${activeTab === "traces" ? "active" : ""}`}
          id="traces"
        >
          <TransactionTraces transactionTraces={transactionTraces} />
        </div>
        <div
          className={`tab ram ${activeTab === "ram" ? "active" : ""}`}
          id="ram"
        >
          <table>
            <thead>
              <tr>
                <th>Account</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {ramDeltas.map((delta, index) => (
                <tr key={index}>
                  <td>{delta.account}</td>
                  <td>
                    {delta.delta > 0 ? "Consumed" : "Released"}{" "}
                    {Math.abs(delta.delta)} Bytes
                  </td>
                </tr>
              ))}
              {!ramDeltas.length && (
                <tr>
                  <td colSpan={2}>No RAM Deltas for this transaction</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div
          className={`tab raw ${activeTab === "raw" ? "active" : ""}`}
          id="raw"
        >
          <JsonViewer value={transaction?.raw || transaction} />
        </div>
      </div>
    </>
  );
};

export default Transaction;
