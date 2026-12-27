import { useState, type ReactNode } from "react";
import Skeleton from "react-loading-skeleton";

import { TransactionLookupError } from "../../services/transactionLookup";
import { dateToISO, formatTimestamp } from "../../utilities/date";
import Icon from "../ui/Icon";

import "./detail-summary.css";

type Lookup = {
  kind: "Transaction" | "Block";
  id?: string;
};

const transactionMessages = {
  invalid: {
    title: "Invalid transaction ID",
    description: "Enter a 64-character hexadecimal transaction ID.",
  },
  pending: {
    checking: "Transaction pending. Checking again…",
    title: "Transaction pending",
    description:
      "A provider reported this transaction as pending. Check again later for execution and finality.",
  },
  indexing: {
    checking: "Transaction in a block. Waiting for history…",
    title: "Transaction history delayed",
    description:
      "A chain node reported this transaction in a block. Retry later to load its details.",
  },
  failed: {
    checking: "A chain node reported a failure. Checking history…",
    title: "Transaction reported as failed",
    description:
      "A chain node reported a failure. Transaction details are unavailable.",
  },
  forked: {
    checking: "Transaction forked out. Checking history…",
    title: "Transaction forked out",
    description:
      "A chain node reported that the block containing this transaction left the active chain. Check again later.",
  },
  missing: {
    checking: "Transaction may still be indexing. Checking again…",
    title: "Transaction not found",
    description: "Check the ID or try again if this was just submitted.",
  },
  unavailable: {
    checking: "Could not check all history providers. Retrying…",
    title: "Unable to load transaction",
    description:
      "Some history providers could not be checked. Retry or switch providers in network settings.",
  },
};

function lookupMessage(
  kind: Lookup["kind"],
  id: string | undefined,
  error: Error | null,
): {
  title: string;
  description: string;
  checking?: string;
} {
  if (!id)
    return {
      title: `${kind} ID required`,
      description: "Enter an ID in the search bar.",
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
      title: "Block not found",
      description: "Check the ID or try again if this was just submitted.",
    };
  return {
    title: `Unable to load ${kind.toLowerCase()}`,
    description:
      "The provider could not return this data. Try again or switch providers in network settings.",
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
            ? `${kind} lookup paused. It will resume automatically.`
            : (message.checking ?? `Loading ${kind.toLowerCase()}…`)}
        </h1>
        {copy}
        {initialLoad && <Skeleton count={3} />}
      </section>
    );
  }

  return (
    <section className="cont_sec chain-summary" role="alert">
      <h1>{message.title}</h1>
      <p>{message.description}</p>
      {copy || (id && <code>{id}</code>)}
      {id && !invalid && (
        <button type="button" className="chain-button" onClick={retry}>
          <Icon name="refresh" /> Retry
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
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children ?? "Unknown"}</dd>
    </div>
  );
}

function CopyId({ kind, id }: Required<Lookup>) {
  const [result, setResult] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(id);
      setResult("Copied");
    } catch {
      setResult("Copy failed. Select the ID to copy it manually.");
    }
  };

  return (
    <div className="chain-id">
      <span>{kind} ID</span>
      <code>{id}</code>
      <button
        type="button"
        className="chain-button"
        aria-label={`Copy ${kind.toLowerCase()} ID`}
        onClick={copy}
      >
        <Icon name={result === "Copied" ? "check" : "clipboard"} />
        Copy ID
      </button>
      <span role="status">{result}</span>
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
          <span>Time unavailable</span>
        )}
      </div>
      {children}
      <CopyId key={id} id={id} kind={kind} />
      <dl className="chain-facts chain-metrics">{metrics}</dl>
    </section>
  );
}
