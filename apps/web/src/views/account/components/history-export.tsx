import { useQuery } from "@tanstack/react-query";
import { startOfMonth, startOfYear, subMonths, subYears } from "date-fns";
import { Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useTranslation } from "../../../app/i18n";
import {
  checkEndpointHealth,
  type EndpointHealth,
} from "../../../app/services/endpointHealth";
import { formatTimestamp } from "../../../app/utilities/date";
import { bytesFormat, numberFormat } from "../../../app/utilities/format";
import { resolveNetworkEndpoints } from "../../../app/utilities/network-endpoints";
import {
  type ExportFormat,
  type ExportProgress,
  type HistorySelection,
  type PreparedExport,
  prepareHistoryExport,
} from "../transaction-export";

type ExportState =
  | { kind: "idle" | "cancelled" | "failed" }
  | ({ kind: "running" } & ExportProgress)
  | { kind: "ready"; result: PreparedExport };

const lagWarningBlocks = 100;
const datePattern = "yyyy-MM-dd'T'HH:mm";
type Dates = { from: string; to: string };
const noDates = { from: "", to: "" };

function ExportDates({
  dates,
  change,
}: {
  dates: Dates;
  change: (dates: Dates) => void;
}) {
  const { t } = useTranslation();

  function period(unit: "month" | "year", previous: boolean) {
    const now = new Date();
    const start = unit === "month" ? startOfMonth(now) : startOfYear(now);
    const earlier = unit === "month" ? subMonths(start, 1) : subYears(start, 1);
    change({
      from: formatTimestamp(previous ? earlier : start, datePattern),
      to: previous
        ? formatTimestamp(
            new Date(start.getTime() - 1),
            datePattern + ":ss.SSS",
          )
        : "",
    });
  }
  return (
    <>
      <div className="export-shortcuts">
        <button type="button" onClick={() => period("month", false)}>
          {t("account.thisMonth")}
        </button>
        <button type="button" onClick={() => period("month", true)}>
          {t("account.lastMonth")}
        </button>
        <button type="button" onClick={() => period("year", false)}>
          {t("account.thisYear")}
        </button>
        <button type="button" onClick={() => period("year", true)}>
          {t("account.lastYear")}
        </button>
        <button type="button" onClick={() => change(noDates)}>
          {t("common.clear")}
        </button>
      </div>
      <div className="export-dates">
        <label>
          {t("common.start")}
          <input
            type="datetime-local"
            step="any"
            value={dates.from}
            onChange={(event) => change({ ...dates, from: event.target.value })}
          />
        </label>
        <label>
          {t("common.end")}
          <input
            type="datetime-local"
            step="any"
            value={dates.to}
            onChange={(event) => change({ ...dates, to: event.target.value })}
          />
        </label>
      </div>
      <small>{t("account.exportTimeHint")}</small>
    </>
  );
}

function ProviderCoverage({
  health,
  endpoint,
}: {
  health?: EndpointHealth;
  endpoint: string;
}) {
  const { t } = useTranslation();
  if (!health) return <small>{t("settings.checking")}</small>;
  return (
    <div className="export-provider">
      <span>
        {endpoint.replace(/^https?:\/\//, "")} ·{" "}
        {health.coverage === "full"
          ? t("settings.fullHistory")
          : health.coverage === "partial"
            ? t("settings.partialHistory")
            : t("settings.unknownCoverage")}
      </span>
      {health.coverage === "partial" && (
        <span role="alert">
          {t("account.exportPartialProvider")}{" "}
          {health.dataSince != null &&
            t("settings.dataSince", {
              date: formatTimestamp(health.dataSince, "PP"),
            })}
        </span>
      )}
      {health.blocksBehind > lagWarningBlocks && (
        <span role="alert">
          {t("account.exportLag", {
            blocks: numberFormat(health.blocksBehind),
          })}
        </span>
      )}
    </div>
  );
}

function ExportStatus({ state }: { state: ExportState }) {
  const { t } = useTranslation();
  switch (state.kind) {
    case "failed":
      return <p role="alert">{t("account.downloadFailedTryAgain")}</p>;
    case "cancelled":
      return <p role="status">{t("account.exportCancelled")}</p>;
    case "running":
      return (
        <p role="status">
          {t("account.exportProgress", {
            scanned: numberFormat(state.scanned),
            matched: numberFormat(state.matched),
            size: bytesFormat(state.bytes, 1),
          })}
        </p>
      );
    case "ready": {
      const { warning, matched, scanned, transactions, blob } = state.result;
      return (
        <>
          <p role="status">
            {matched
              ? t("account.exportReady", {
                  scanned: numberFormat(scanned),
                  matched: numberFormat(matched),
                  transactions: numberFormat(transactions),
                  size: bytesFormat(blob.size, 1),
                })
              : t("account.exportEmpty")}
          </p>
          {warning && (
            <p role="alert">
              {warning === "limit"
                ? t("account.exportLimit")
                : warning === "interrupted"
                  ? t("account.exportInterrupted")
                  : warning === "inconsistent"
                    ? t("account.exportIncomplete")
                    : t("account.exportUnverified")}
            </p>
          )}
        </>
      );
    }
    default:
      return null;
  }
}

function ExportPreview({ result }: { result: PreparedExport }) {
  const { t } = useTranslation();
  const title = t("account.exportPreview", {
    shown: result.preview.length,
    total: numberFormat(result.matched),
  });
  return (
    <>
      <h4>{title}</h4>
      <div
        className="export-preview"
        tabIndex={0}
        role="region"
        aria-label={title}
      >
        <ol>
          {result.preview.map((row) => (
            <li key={row.index}>
              <div>
                <span>
                  {formatTimestamp(
                    row.time,
                    "yyyy-MM-dd HH:mm:ss 'UTC'",
                    true,
                  ) || t("common.timeUnavailable")}
                </span>
                {row.id && (
                  <small title={row.id}>
                    {t("common.txId")} {row.id.slice(0, 12)}…
                  </small>
                )}
              </div>
              <div>
                <strong>
                  {row.contract}::{row.name}
                </strong>
                {(row.from || row.to) && (
                  <small>
                    {row.from} → {row.to}
                  </small>
                )}
              </div>
              <div>
                <strong>
                  {row.amount} {row.symbol}
                </strong>
                <small>
                  {t("common.status")} · {row.status}
                </small>
              </div>
              {row.memo && (
                <span className="export-memo" title={row.memo}>
                  {t("common.memo")} · {row.memo}
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}

function saveExport({ blob, filename }: PreparedExport) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  link.href = url;
  link.download = filename;
  link.click();
}

function ExportOptions({
  selection,
  prepare,
  reset,
  close,
  state,
}: {
  selection: HistorySelection;
  prepare: (selection: HistorySelection, format: ExportFormat) => void;
  reset: () => void;
  close: () => void;
  state: ExportState;
}) {
  const { t } = useTranslation();
  const { request, account, filterAction } = selection;
  const running = state.kind === "running";
  const [preset, setPreset] = useState<"history" | "wax" | "bookkeeping">(
    request ? "history" : "wax",
  );
  const [historyFormat, setHistoryFormat] = useState<"csv" | "json">("csv");
  const [historyDates, setHistoryDates] = useState(() => ({
    from: formatTimestamp(request?.after, datePattern),
    to: formatTimestamp(request?.before, datePattern),
  }));
  const [transferDates, setTransferDates] = useState(noDates);
  const history = preset === "history";
  const dates = history ? historyDates : transferDates;
  const format: ExportFormat = history ? historyFormat : preset;
  const reversed =
    !!dates.from && !!dates.to && new Date(dates.from) >= new Date(dates.to);

  function submit() {
    if (reversed) return;
    const query: Record<string, string> = history
      ? { ...request }
      : { filter: preset === "wax" ? "eosio.token:transfer" : "*:transfer" };
    delete query.after;
    delete query.before;
    if (dates.from) query.after = new Date(dates.from).toISOString();
    if (dates.to) query.before = new Date(dates.to).toISOString();
    prepare(
      {
        account,
        request: query,
        filterAction: history ? filterAction : () => true,
      },
      format,
    );
  }
  if (state.kind === "ready" && state.result.matched) return null;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <fieldset disabled={running} onChange={reset}>
        <div
          className="export-presets"
          role="radiogroup"
          aria-label={t("account.scope")}
        >
          {(["history", "wax", "bookkeeping"] as const).map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="export-preset"
                value={value}
                checked={preset === value}
                disabled={value === "history" && !request}
                onChange={() => setPreset(value)}
              />
              {value === "history"
                ? t("account.filteredHistory")
                : value === "wax"
                  ? t("account.waxTransfersOnly")
                  : t("account.bookkeeping")}
            </label>
          ))}
        </div>
        <p>
          {history
            ? t("account.exportScope")
            : preset === "wax"
              ? t("account.waxExportScope")
              : t("account.bookkeepingScope")}
        </p>
        <ExportDates
          dates={dates}
          change={(value) => {
            (history ? setHistoryDates : setTransferDates)(value);
            reset();
          }}
        />
        {history && (
          <div
            className="export-formats"
            role="radiogroup"
            aria-label={t("account.exportFormat")}
          >
            {(["csv", "json"] as const).map((value) => (
              <label key={value}>
                <input
                  type="radio"
                  name="export-format"
                  value={value}
                  checked={historyFormat === value}
                  onChange={() => setHistoryFormat(value)}
                />
                {value.toUpperCase()}
              </label>
            ))}
          </div>
        )}
        {reversed && (
          <p role="alert">{t("common.endTimeMustBeAfterStartTime")}</p>
        )}
      </fieldset>
      <ExportStatus state={state} />
      <div className="export-buttons">
        {running ? (
          <button type="button" onClick={reset}>
            {t("common.cancel")}
          </button>
        ) : (
          <>
            <button type="button" onClick={close}>
              {t("account.close")}
            </button>
            <button type="submit" disabled={reversed}>
              {t("account.previewExport")}
            </button>
          </>
        )}
      </div>
    </form>
  );
}

function ExportDialog({
  selection,
  close,
}: {
  selection: HistorySelection;
  close: () => void;
}) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const controllerRef = useRef<AbortController>(null);
  const [state, setState] = useState<ExportState>({ kind: "idle" });
  const endpoint = resolveNetworkEndpoints().historyV2Endpoint;
  const { data: health } = useQuery({
    queryKey: ["historyHealth", endpoint],
    queryFn: () => checkEndpointHealth("historyV2", endpoint),
    staleTime: 30000,
  });

  useEffect(() => {
    dialogRef.current.showModal();
    return () => controllerRef.current?.abort();
  }, []);

  function reset() {
    const cancelled = !!controllerRef.current;
    controllerRef.current?.abort();
    controllerRef.current = null;
    setState({ kind: cancelled ? "cancelled" : "idle" });
  }

  async function prepare(options: HistorySelection, format: ExportFormat) {
    if (controllerRef.current) return;
    controllerRef.current = new AbortController();
    const { signal } = controllerRef.current;
    setState({ kind: "running", scanned: 0, matched: 0, bytes: 0 });
    try {
      const currentHealth =
        health ?? (await checkEndpointHealth("historyV2", endpoint));
      signal.throwIfAborted();
      const result = await prepareHistoryExport(
        options,
        format,
        signal,
        (counts) => setState({ kind: "running", ...counts }),
        currentHealth.coverage !== "full" ||
          currentHealth.blocksBehind > lagWarningBlocks,
      );
      signal.throwIfAborted();
      setState({ kind: "ready", result });
    } catch {
      if (!signal.aborted) setState({ kind: "failed" });
    } finally {
      if (!signal.aborted) controllerRef.current = null;
    }
  }

  const result =
    state.kind === "ready" && state.result.matched ? state.result : null;
  return (
    <dialog
      ref={dialogRef}
      className="history-export"
      aria-labelledby="export-title"
      onCancel={reset}
      onClose={close}
    >
      <h3 id="export-title">
        {t("account.exportTransactions", { account: selection.account })}
      </h3>
      <ProviderCoverage endpoint={endpoint} health={health} />
      <ExportOptions
        selection={selection}
        state={state}
        reset={reset}
        prepare={prepare}
        close={() => dialogRef.current.close()}
      />
      {result && (
        <>
          <ExportStatus state={state} />
          <ExportPreview result={result} />
          <div className="export-buttons">
            <button type="button" onClick={() => dialogRef.current.close()}>
              {t("account.close")}
            </button>
            <button type="button" onClick={reset}>
              {t("account.exportBack")}
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  saveExport(result);
                } catch {
                  setState({ kind: "failed" });
                }
              }}
            >
              {result.blob.type.startsWith("application/json")
                ? t("account.downloadJson")
                : t("account.downloadCsv")}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}

export function ExportHistory(selection: HistorySelection) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Download size={16} aria-hidden="true" />
        {t("account.export")}
      </button>
      {open && (
        <ExportDialog selection={selection} close={() => setOpen(false)} />
      )}
    </>
  );
}
