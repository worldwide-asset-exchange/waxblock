import { useState, type ReactNode } from "react";
import Skeleton from "react-loading-skeleton";

import { dateToISO, formatTimestamp } from "../../utilities/date";
import Icon from "../ui/Icon";

import "./detail-summary.css";

type Lookup = {
  kind: "Transaction" | "Block";
  id?: string;
};

export function LookupState({
  kind,
  id,
  error,
  loading,
  retry,
}: Lookup & {
  error: Error | null;
  loading: boolean;
  retry: () => void;
}) {
  if (id && loading) {
    return (
      <section className="cont_sec chain-summary" aria-busy="true">
        <h1>Loading {kind.toLowerCase()}…</h1>
        <Skeleton count={3} />
      </section>
    );
  }

  // A bare 404 may mean the provider doesn't serve this endpoint.
  const data = (
    error as {
      data?: {
        error?: { name?: string; what?: string };
        message?: string;
      };
    }
  )?.data;
  const missing =
    kind === "Block"
      ? data?.error?.name === "unknown_block_exception" ||
        data?.error?.what === "unknown block" ||
        data?.message === "Block not found"
      : error?.message === "Transaction not found" ||
        data?.message === "Transaction not found";

  return (
    <section className="cont_sec chain-summary" role="alert">
      <h1>
        {!id
          ? `${kind} ID required`
          : missing
            ? `${kind} not found`
            : `Unable to load ${kind.toLowerCase()}`}
      </h1>
      <p>
        {!id
          ? "Enter an ID in the search bar."
          : missing
            ? "Check the ID or try again if this was just submitted."
            : "The provider could not return this data. Try again or switch providers in network settings."}
      </p>
      {id && <code>{id}</code>}
      {id && (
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
