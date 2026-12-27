import { useState, type ReactNode } from "react";
import Skeleton from "react-loading-skeleton";

import { useTranslation } from "../../i18n";
import { TransactionLookupError } from "../../services/transactionLookup";
import { dateToISO, formatTimestamp } from "../../utilities/date";
import Icon from "../ui/Icon";

import "./detail-summary.css";

type Lookup = {
  kind: "Transaction" | "Block";
  id?: string;
};

const lookupMessages = {
  Block: {
    loading: "blockchain.loadingBlock",
    paused: "blockchain.pausedBlock",
    required: "blockchain.blockRequired",
    missing: "blockchain.blockNotFound",
    failed: "blockchain.loadBlockFailed",
    id: "blockchain.blockId",
    copy: "blockchain.copyBlockId",
  },
  Transaction: {
    loading: "blockchain.loadingTransaction",
    paused: "blockchain.pausedTransaction",
    required: "blockchain.transactionRequired",
    missing: "blockchain.transactionNotFound",
    failed: "blockchain.loadTransactionFailed",
    id: "blockchain.transactionId",
    copy: "blockchain.copyTransactionId",
  },
} as const;

const transactionMessages = {
  invalid: {
    title: "blockchain.transactionInvalidTitle",
    description: "blockchain.transactionInvalidDescription",
  },
  pending: {
    checking: "blockchain.transactionPendingChecking",
    title: "blockchain.transactionPendingTitle",
    description: "blockchain.transactionPendingDescription",
  },
  indexing: {
    checking: "blockchain.transactionIndexingChecking",
    title: "blockchain.transactionIndexingTitle",
    description: "blockchain.transactionIndexingDescription",
  },
  failed: {
    checking: "blockchain.transactionFailedChecking",
    title: "blockchain.transactionFailedTitle",
    description: "blockchain.transactionFailedDescription",
  },
  forked: {
    checking: "blockchain.transactionForkedChecking",
    title: "blockchain.transactionForkedTitle",
    description: "blockchain.transactionForkedDescription",
  },
  missing: {
    checking: "blockchain.transactionMissingChecking",
    title: "blockchain.transactionNotFound",
    description: "blockchain.checkId",
  },
  unavailable: {
    checking: "blockchain.transactionUnavailableChecking",
    title: "blockchain.loadTransactionFailed",
    description: "blockchain.transactionUnavailableDescription",
  },
} as const;

function lookupMessage(
  kind: Lookup["kind"],
  id: string | undefined,
  error: Error | null,
) {
  const labels = lookupMessages[kind];
  if (!id)
    return {
      title: labels.required,
      description: "blockchain.enterId" as const,
    };
  if (error instanceof TransactionLookupError)
    return transactionMessages[error.reason];

  // A bare 404 may mean the provider doesn't serve this endpoint.
  const data = (
    error as {
      data?: {
        error?: { name?: string; what?: string };
        message?: string;
      };
    }
  )?.data;
  if (
    kind === "Block" &&
    (data?.error?.name === "unknown_block_exception" ||
      data?.error?.what === "unknown block" ||
      data?.message === "Block not found")
  )
    return {
      title: labels.missing,
      description: "blockchain.checkId" as const,
    };
  return {
    title: labels.failed,
    description: "blockchain.providerError" as const,
  };
}

export function LookupState({
  kind,
  id,
  error,
  loading,
  paused,
  retry,
}: Lookup & {
  error: Error | null;
  loading: boolean;
  paused?: boolean;
  retry: () => void;
}) {
  const { t } = useTranslation();
  const labels = lookupMessages[kind];
  const message = lookupMessage(kind, id, error);
  const invalid =
    error instanceof TransactionLookupError && error.reason === "invalid";
  const copy = kind === "Transaction" && id && !invalid && (
    <CopyId key={id} id={id} kind={kind} />
  );
  if (id && loading) {
    const initialLoad = !error && !paused;
    return (
      <section className="cont_sec chain-summary" aria-busy={initialLoad}>
        <h1 aria-live="polite">
          {paused
            ? t(labels.paused)
            : t("checking" in message ? message.checking : labels.loading)}
        </h1>
        {copy}
        {initialLoad && <Skeleton count={3} />}
      </section>
    );
  }

  return (
    <section className="cont_sec chain-summary" role="alert">
      <h1>{t(message.title)}</h1>
      <p>{t(message.description)}</p>
      {copy || (id && <code>{id}</code>)}
      {id && !invalid && (
        <button type="button" className="chain-button" onClick={retry}>
          <Icon name="refresh" /> {t("common.retry")}
        </button>
      )}
    </section>
  );
}

export function Fact({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <div>
      <dt>{label}</dt>
      <dd>{children ?? t("common.unknown")}</dd>
    </div>
  );
}

function CopyId({ kind, id }: Required<Lookup>) {
  const { t } = useTranslation();

  const [result, setResult] = useState<
    "common.copied" | "blockchain.copyFailed" | null
  >(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(id);
      setResult("common.copied");
    } catch {
      setResult("blockchain.copyFailed");
    }
  };

  return (
    <div className="chain-id">
      <span>{t(lookupMessages[kind].id)}</span>
      <code>{id}</code>
      <button
        type="button"
        className="chain-button"
        aria-label={t(lookupMessages[kind].copy)}
        onClick={copy}
      >
        <Icon name={result === "common.copied" ? "check" : "clipboard"} />
        {t("blockchain.copyIdLabel")}
      </button>
      <span role="status">{result && t(result)}</span>
    </div>
  );
}

export function DetailSummary({
  kind,
  id,
  title,
  timestamp,
  children,
  metrics,
}: Required<Lookup> & {
  title: string;
  timestamp?: string;
  children: ReactNode;
  metrics: ReactNode;
}) {
  const { t } = useTranslation();

  const iso = dateToISO(timestamp);
  return (
    <section className="cont_sec chain-summary">
      <div className="chain-heading">
        <h1>{title}</h1>
        {iso ? (
          <time dateTime={iso}>
            {formatTimestamp(iso, "MMM dd yyyy, HH:mm:ss.SSS 'UTC'", true)}
          </time>
        ) : (
          <span>{t("common.timeUnavailable")}</span>
        )}
      </div>
      {children}
      <CopyId key={id} id={id} kind={kind} />
      <dl className="chain-facts chain-metrics">{metrics}</dl>
    </section>
  );
}
