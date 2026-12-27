import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router";

import { Fact } from "../../app/components/blockchain/detail-summary";
import JsonViewer from "../../app/components/ui/JsonViewer";
import config from "../../app/config";
import { useTranslation } from "../../app/i18n";
import { formatTimestamp } from "../../app/utilities/date";
import { decodeProposal } from "../../app/utilities/multisig";
import TransactionActions from "../transaction/components/transaction-actions";
import { getHistoricalProposal } from "./history";
import { isName } from "./proposals";

type Historical = NonNullable<
  Awaited<ReturnType<typeof getHistoricalProposal>>
>;

export default function HistoricalProposal({
  scope,
  name,
  event,
}: {
  scope: string;
  name: string;
  event: string;
}) {
  const { t } = useTranslation();
  const { data, isLoading, isPaused, isError, refetch } = useQuery({
    queryKey: ["msigEvent", config.endpoints.historyV2, scope, name, event],
    queryFn: ({ signal }) => getHistoricalProposal(scope, name, event, signal),
  });
  const close = data?.close;
  return (
    <section className="cont_sec chain-summary msig-panel">
      <Helmet>
        <title>
          {name} | {scope} | {t("msig.msigBlockWaxExplorer")}
        </title>
      </Helmet>
      <div className="chain-heading">
        <Link to="/msig">{t("navigation.msigExplorer")}</Link>
        {close && (
          <Link to={"/msig/" + scope + "?status=" + close.outcome}>
            {t("msig.byProposer", { scope })}
          </Link>
        )}
      </div>
      <h1>{name}</h1>
      {isLoading && <p role="status">{t("msig.loadingProposals")}</p>}
      {isPaused && <p role="status">{t("msig.paused")}</p>}
      {(isError || data === null) && (
        <p role="alert">
          {t("msig.eventUnavailable")}{" "}
          <button
            type="button"
            className="chain-button"
            onClick={() => void refetch()}
          >
            {t("common.retry")}
          </button>
        </p>
      )}
      {close && (
        <>
          <dl className="chain-facts">
            <Fact label={t("common.status")}>
              {close.outcome === "executed"
                ? t("msig.executed")
                : t("msig.cancelled")}
            </Fact>
            <Fact label={t("common.proposer")}>
              <Link to={"/account/" + scope}>{scope}</Link>
            </Fact>
            <Fact label={t("common.actor")}>
              <Link to={"/account/" + close.actor}>{close.actor}</Link>
            </Fact>
            <Fact label={t("msig.time")}>
              {formatTimestamp(close.timestamp, "PPpp 'UTC'", true) ||
                t("common.timeUnavailable")}
            </Fact>
          </dl>
          <Link to={"/transaction/" + close.id}>
            {t("common.transaction")} · {close.id}
          </Link>
          {data.original ? (
            <OriginalProposal original={data.original} />
          ) : (
            <p role="status">{t("msig.originalUnavailable")}</p>
          )}
        </>
      )}
    </section>
  );
}

function OriginalProposal({ original }: { original: Historical["original"] }) {
  const { t } = useTranslation();
  const [raw, setRaw] = useState(false);
  const { transaction, trx, requested, id } = original;
  const endpoint = config.endpoints.default;
  const decoded = useQuery({
    queryKey: ["msigOriginal", endpoint, id, trx],
    enabled: !!transaction,
    queryFn: () => decodeProposal(transaction, endpoint),
  });
  const levels =
    Array.isArray(requested) &&
    requested.every((level) => isName(level?.actor) && isName(level.permission))
      ? requested
      : undefined;
  return (
    <>
      <div className="chain-heading">
        <h2>{t("msig.multisigTx")}</h2>
        <Link to={"/transaction/" + id}>
          {t("common.transaction")} · {id.slice(0, 12)}…
        </Link>
      </div>
      <p>{t("msig.historicalRequest")}</p>
      <dl className="chain-facts">
        <Fact label={t("msig.expires")}>
          {formatTimestamp(
            transaction?.expiration.toDate(),
            "PPpp 'UTC'",
            true,
          ) || t("common.unavailable")}
        </Fact>
        <Fact label={t("msig.requested")}>
          {levels &&
            (levels
              .map((level) => level.actor + "@" + level.permission)
              .join(", ") ||
              t("common.none"))}
        </Fact>
      </dl>
      {decoded.isLoading && <p role="status">{t("msig.loadingProposals")}</p>}
      {decoded.data && <TransactionActions actions={decoded.data.actions} />}
      {decoded.isPaused && <p role="status">{t("msig.paused")}</p>}
      {(!transaction || decoded.isError) && (
        <p role="alert">
          {t("msig.unableToDecodeThisProposal")}{" "}
          {decoded.isError && (
            <button
              type="button"
              className="chain-button"
              onClick={() => void decoded.refetch()}
            >
              {t("common.retry")}
            </button>
          )}
        </p>
      )}
      <details onToggle={(event) => setRaw(event.currentTarget.open)}>
        <summary>{t("msig.msigRaw")}</summary>
        {raw && <JsonViewer value={{ requested, trx }} />}
      </details>
    </>
  );
}
