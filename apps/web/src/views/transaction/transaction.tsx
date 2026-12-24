import { useQuery } from "@tanstack/react-query";
import { use } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import {
  DetailSummary,
  Fact,
  LookupState,
} from "../../app/components/blockchain/detail-summary";
import JsonViewer from "../../app/components/ui/JsonViewer";
import { WalletContext } from "../../app/contexts/wallet-context";
import useBlockFinality from "../../app/hooks/useBlockFinality";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import TransactionActions from "./components/transaction-actions";
import TransactionTraces from "./components/transaction-traces";

const Transaction = () => {
  const wallet = use(WalletContext);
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

  const [finality] = useBlockFinality([transaction?.block_num]);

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
  const ramDeltas =
    activeTab === "ram"
      ? transactionTraces.flatMap((trace) => trace.account_ram_deltas ?? [])
      : [];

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
        <TransactionStats
          status={status}
          transaction={transaction}
          finality={finality}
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
        <TransactionTabs
          activeTab={activeTab}
          setSearchParams={setSearchParams}
        />
        <div
          className={`tab actions ${activeTab === "actions" ? "active" : ""}`}
          id="actions"
        >
          <TransactionActions key={transaction.id} actions={actions} />
        </div>
        <div
          className={`tab traces ${activeTab === "traces" ? "active" : ""}`}
          id="traces"
        >
          {activeTab === "traces" && (
            <TransactionTraces transactionTraces={transactionTraces} />
          )}
        </div>
        <RamDeltas activeTab={activeTab} ramDeltas={ramDeltas} />
        <div
          className={`tab raw ${activeTab === "raw" ? "active" : ""}`}
          id="raw"
        >
          {activeTab === "raw" && (
            <JsonViewer value={transaction.raw || transaction} />
          )}
        </div>
      </div>
    </>
  );
};

export default Transaction;

function TransactionStats({ status, transaction, finality }) {
  return (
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
      <Fact label="Finality">{transaction.block_num ? finality : null}</Fact>
      <Fact label="Block">
        {transaction.block_num ? (
          <Link to={`/block/${transaction.block_num}`}>
            {transaction.block_num.toLocaleString()}
          </Link>
        ) : null}
      </Fact>
    </dl>
  );
}

function RamDeltas({ activeTab, ramDeltas }) {
  return (
    <div className={`tab ram ${activeTab === "ram" ? "active" : ""}`} id="ram">
      {activeTab === "ram" && (
        <table>
          <thead>
            <tr>
              <th>Account</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            {ramDeltas.map((delta) => (
              <tr key={delta.account}>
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
      )}
    </div>
  );
}

function TransactionTabs({ activeTab, setSearchParams }) {
  return (
    <ul className="tabbbing transaction-tabs">
      <li className={`${activeTab === "actions" ? "active" : ""}`}>
        <a href="#actions" onClick={() => setSearchParams({ tab: "actions" })}>
          Actions
        </a>
      </li>
      <li className={`${activeTab === "traces" ? "active" : ""}`}>
        <a href="#traces" onClick={() => setSearchParams({ tab: "traces" })}>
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
  );
}
