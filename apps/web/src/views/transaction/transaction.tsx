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
import ScrollableTabs from "../../app/components/ui/ScrollableTabs";
import { WalletContext } from "../../app/contexts/wallet-context";
import useBlockFinality, {
  finalityLabel,
} from "../../app/hooks/useBlockFinality";
import { useTranslation, numberLocale } from "../../app/i18n";
import {
  getTransaction,
  isTransactionId,
  TransactionLookupError,
} from "../../app/services/transactionLookup";
import { numberFormat } from "../../app/utilities/format";
import TransactionActions from "./components/transaction-actions";
import TransactionTraces from "./components/transaction-traces";

function useTransaction(id = "") {
  return useQuery({
    queryKey: ["transaction", id],
    enabled: Boolean(id),
    // Malformed IDs fail locally even when the browser is offline.
    networkMode: isTransactionId(id) ? "online" : "always",
    queryFn: ({ signal, client, queryKey }) =>
      getTransaction(
        id,
        signal,
        client.getQueryState(queryKey)?.fetchFailureReason,
      ),
    retry: (failures, error) =>
      failures < 2 &&
      error instanceof TransactionLookupError &&
      error.reason !== "invalid",
    retryDelay: (failures) => 2000 * (failures + 1),
    refetchOnReconnect: false,
  });
}

const Transaction = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { setMultisig } = wallet;
  const params = useParams();
  const navigate = useNavigate();

  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "actions";
  const {
    isPending,
    isPaused,
    refetch,
    failureReason,
    data: transaction,
  } = useTransaction(params.id);

  const transactionTraces = transaction?.traces ?? [];

  const [finality] = useBlockFinality([transaction?.block_num]);

  if (!params.id || !transaction) {
    return (
      <LookupState
        kind="Transaction"
        id={params.id}
        error={failureReason}
        loading={isPending}
        paused={isPaused}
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
        <title>{t("transaction.pageTitle", { id: params.id })}</title>
      </Helmet>
      <DetailSummary
        kind="Transaction"
        title={t("common.transaction")}
        id={transaction.id}
        timestamp={transaction.block_time}
        metrics={
          <>
            <Fact label={t("common.cpuUsage")}>
              {cpu_usage_us != null
                ? t("transaction.microseconds", {
                    amount: numberFormat(cpu_usage_us),
                  })
                : null}
            </Fact>
            <Fact label={t("common.netUsage")}>
              {net_usage_words != null
                ? t("transaction.bytes", {
                    count: net_usage_words * 8,
                    amount: numberFormat(net_usage_words * 8),
                  })
                : null}
            </Fact>
            <Fact label={t("common.actions")}>
              {numberFormat(actions.length)}
            </Fact>
            <Fact label={t("transaction.traces")}>
              {numberFormat(transactionTraces.length)}
            </Fact>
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
          <h2>{t("transaction.transactionDetails")}</h2>
          {actions.length > 0 && (
            <button type="button" className="chain-button" onClick={copyAsMsig}>
              {t("transaction.copyAsMsig")}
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

const failureLabels = {
  soft_fail: "transaction.softFail",
  hard_fail: "transaction.hardFail",
  delayed: "transaction.delayed",
  expired: "transaction.expired",
  failed: "transaction.failed",
} as const;
function TransactionStats({ status, transaction, finality }) {
  const { t } = useTranslation();

  return (
    <dl className="chain-facts">
      <Fact label={t("transaction.execution")}>
        {status === "executed" ? (
          <span className="chain-success">{t("transaction.executed")}</span>
        ) : status === "unknown" || !status ? (
          t("common.unknown")
        ) : (
          <span className="chain-failure">
            {Object.prototype.hasOwnProperty.call(failureLabels, status)
              ? t(failureLabels[status as keyof typeof failureLabels])
              : status[0].toUpperCase() + status.slice(1).replace(/_/g, " ")}
          </span>
        )}
      </Fact>
      <Fact label={t("common.finality")}>
        {transaction.block_num ? finalityLabel(finality) : null}
      </Fact>
      <Fact label={t("common.block")}>
        {transaction.block_num ? (
          <Link to={`/block/${transaction.block_num}`}>
            {transaction.block_num.toLocaleString(numberLocale)}
          </Link>
        ) : null}
      </Fact>
    </dl>
  );
}

function RamDeltas({ activeTab, ramDeltas }) {
  const { t } = useTranslation();

  return (
    <div className={`tab ram ${activeTab === "ram" ? "active" : ""}`} id="ram">
      {activeTab === "ram" && (
        <table>
          <thead>
            <tr>
              <th>{t("common.account")}</th>
              <th>{t("transaction.change")}</th>
            </tr>
          </thead>
          <tbody>
            {ramDeltas.map((delta) => (
              <tr key={delta.account}>
                <td>{delta.account}</td>
                <td>
                  {t(
                    delta.delta > 0
                      ? "transaction.consumed"
                      : "transaction.released",
                    {
                      count: Math.abs(delta.delta),
                      amount: numberFormat(Math.abs(delta.delta)),
                    },
                  )}
                </td>
              </tr>
            ))}
            {!ramDeltas.length && (
              <tr>
                <td colSpan={2}>
                  {t("transaction.noRamDeltasForThisTransaction")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}

function TransactionTabs({ activeTab, setSearchParams }) {
  const { t } = useTranslation();

  return (
    <ScrollableTabs
      label={t("transaction.transactionDetails")}
      activeTab={activeTab}
    >
      {Object.entries({
        actions: t("common.actions"),
        traces: t("transaction.traces"),
        ram: t("transaction.ramDeltas"),
        raw: t("common.raw"),
      }).map(([tab, label]) => (
        <a
          key={tab}
          href={"#" + tab}
          aria-current={activeTab === tab ? "page" : undefined}
          onClick={() => setSearchParams({ tab })}
        >
          {label}
        </a>
      ))}
    </ScrollableTabs>
  );
}
