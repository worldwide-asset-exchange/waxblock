import { useInfiniteQuery } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  CalendarDays,
  RefreshCw,
} from "lucide-react";
import { useMemo, useState } from "react";

import config from "../../../app/config";
import { useTranslation } from "../../../app/i18n";
import { formatTimestamp } from "../../../app/utilities/date";
import { numberFormat } from "../../../app/utilities/format";
import Activity, { type Metric } from "./activity";
import Amount from "./amount";
import Comparison from "./comparison";
import {
  type Analytics,
  type AnalyticsRange,
  loadBatch,
  nextBatch,
  summarize,
  utcRange,
  type TimeWindow,
} from "./history";
import Rankings from "./rankings";

import "./analytics.css";

export default function AccountAnalytics({ account }: { account: string }) {
  const { t } = useTranslation();
  // A background endpoint change must not reset the scan or mix provider offsets.
  const [range, setRange] = useState<AnalyticsRange>(7);
  const [refresh, setRefresh] = useState(0);
  const enabled = Object.keys(config.endpoints.historyV2).length > 0;
  const [metric, setMetric] = useState<Metric>("transactions");
  const query = useInfiniteQuery({
    queryKey: ["accountAnalytics", config.chain_id, account, range, refresh],
    initialPageParam: undefined as ReturnType<typeof nextBatch>,
    queryFn: ({ signal, pageParam }) =>
      loadBatch(account, range, signal, pageParam),
    getNextPageParam: nextBatch,
    enabled,
    refetchOnReconnect: false,
    gcTime: 0,
  });
  const pages = query.data?.pages;
  const data = useMemo(
    () => pages && summarize(account, pages),
    [account, pages],
  );
  if (!enabled) {
    return (
      <p role="status">
        {t("account.transactionHistoryIsUnavailableOnThisNetwork")}
      </p>
    );
  }
  return (
    <div className="account-analytics">
      <div className="analytics-toolbar">
        <RangePicker range={range} onChange={setRange} />
        <button
          type="button"
          className="analytics-refresh"
          aria-label={t("common.refresh")}
          disabled={query.isFetching}
          onClick={() => setRefresh((value) => value + 1)}
        >
          <RefreshCw size={16} aria-hidden="true" />{" "}
          <span>{t("common.refresh")}</span>
        </button>
      </div>
      {query.isPending && <p role="status">{t("account.loadingAnalytics")}</p>}
      {query.isError && !data && <p role="alert">{t("account.loadFailed")}</p>}
      {data && (
        <>
          <Coverage
            data={data}
            failed={
              !query.isFetchingNextPage &&
              (query.isFetchNextPageError || data.coverage === "interrupted")
            }
          >
            {query.hasNextPage && (
              <button
                type="button"
                className="analytics-more"
                disabled={query.isFetching}
                onClick={() =>
                  void query.fetchNextPage({ cancelRefetch: false })
                }
              >
                {query.isFetchingNextPage
                  ? t("account.loadingMoreRows")
                  : t("account.loadMoreHistory")}
              </button>
            )}
          </Coverage>
          {data.actions ? (
            <>
              <Totals data={data} />
              {data.canCompare && <Comparison data={data} account={account} />}
              <Activity data={data} metric={metric} setMetric={setMetric} />
              <Rankings data={data} />
            </>
          ) : (
            <p role="status">
              {data.partial
                ? t("account.dataUnavailable")
                : t("account.noActionsFound")}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function RangePicker({
  range,
  onChange,
}: {
  range: AnalyticsRange;
  onChange: (value: AnalyticsRange) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const custom = typeof range !== "number";
  return (
    <>
      <div
        role="group"
        className="analytics-segments"
        aria-label={t("account.analyticsRange")}
      >
        {([1, 7, 30] as const).map((days) => (
          <button
            key={days}
            type="button"
            aria-pressed={days === range}
            onClick={() => {
              setOpen(false);
              onChange(days);
            }}
          >
            {days === 1
              ? t("account.last24Hours")
              : days === 7
                ? t("account.last7Days")
                : t("account.last30Days")}
          </button>
        ))}
        <button
          type="button"
          aria-label={t("account.customRange")}
          aria-expanded={open}
          aria-pressed={custom}
          onClick={() => setOpen((value) => !value)}
        >
          <CalendarDays size={15} aria-hidden="true" />
          <span>{t("account.customRange")}</span>
        </button>
      </div>
      {open && (
        <CustomDates
          value={custom ? range : undefined}
          apply={(value) => {
            onChange(value);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function CustomDates({
  value,
  apply,
}: {
  value?: TimeWindow;
  apply: (range: AnalyticsRange) => void;
}) {
  const { t } = useTranslation();
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [start, setStart] = useState(() =>
    value ? new Date(value.start).toISOString().slice(0, 10) : "",
  );
  const [end, setEnd] = useState(() =>
    value ? new Date(value.end).toISOString().slice(0, 10) : today,
  );
  const reversed = !!end && start > end;
  return (
    <form
      className="analytics-dates"
      onSubmit={(event) => {
        event.preventDefault();
        if (start && end && !reversed && end <= today)
          apply(utcRange(start, end));
      }}
    >
      <label>
        {t("account.startUtc")}
        <input
          type="date"
          max={today}
          required
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      <label>
        {t("account.endUtc")}
        <input
          type="date"
          max={today}
          required
          value={end}
          onChange={(e) => setEnd(e.target.value)}
        />
      </label>
      <button type="submit" disabled={reversed || !start || !end}>
        {t("common.apply")}
      </button>
      {reversed && <p role="alert">{t("account.reversedDates")}</p>}
    </form>
  );
}

function Coverage({
  data,
  failed,
  children,
}: {
  data: Analytics;
  failed: boolean;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const clock = (time: number) => formatTimestamp(time, "PP HH:mm", true);
  const hourly = data.interval < 86400000;
  const unit = hourly ? 3600000 : 86400000;
  const elapsed = (data.end - data.coveredFrom) / unit;
  const total = (data.end - data.start) / unit;
  const duration = {
    loaded: numberFormat(Math.floor(elapsed * 10) / 10),
    total: numberFormat(Math.ceil(total * 10) / 10),
  };
  return (
    <div className="analytics-coverage">
      <div role="status">
        <bdi>
          {t("account.analyticsWindow", {
            start: clock(data.start),
            end: clock(data.end),
          })}
        </bdi>
        {data.partial && (
          <div className="analytics-warning">
            <strong>{t("account.partialHistory")}</strong>{" "}
            {data.coveredFrom > data.start &&
              (hourly
                ? t("account.coveredHours", duration)
                : t("account.coveredDays", duration))}{" "}
            {t("account.scannedRows", { rows: numberFormat(data.scanned) })}{" "}
            {failed
              ? t("account.historyInterrupted")
              : data.coverage === "limit" && !children
                ? t("account.historyLimit")
                : null}{" "}
            {data.providerLimited && t("account.providerCoverage")}{" "}
            {data.incomplete && t("account.historySkipped")}
            {data.coveredFrom > data.start && data.actions > 0 && (
              <div>
                {t("account.oldestHistory", {
                  time: formatTimestamp(data.oldest, "PP HH:mm:ss", true),
                })}
              </div>
            )}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

function Totals({ data }: { data: Analytics }) {
  const { t } = useTranslation();
  return (
    <div>
      <dl className="analytics-totals">
        <div>
          <dt>{t("common.transactions")}</dt>
          <dd>{numberFormat(data.transactions)}</dd>
        </div>
        <div>
          <dt>{t("common.actions")}</dt>
          <dd>{numberFormat(data.actions)}</dd>
        </div>
        <div className="analytics-in">
          <dt>
            <ArrowDownLeft size={16} aria-hidden="true" />
            {t("account.received")}
          </dt>
          <dd>
            <Amount units={data.incoming} symbol />
          </dd>
        </div>
        <div className="analytics-out">
          <dt>
            <ArrowUpRight size={16} aria-hidden="true" />
            {t("account.sent")}
          </dt>
          <dd>
            <Amount units={data.outgoing} symbol />
          </dd>
        </div>
        <div
          className={
            data.net > 0n
              ? "analytics-in"
              : data.net < 0n
                ? "analytics-out"
                : ""
          }
        >
          <dt>
            <ArrowRightLeft size={16} aria-hidden="true" />
            {t("account.netFlow")}
          </dt>
          <dd>
            <Amount units={data.net} signed symbol />
          </dd>
        </div>
      </dl>
      <p className="analytics-note">
        {t("account.analyticsScope", { symbol: config.token_symbol })}
      </p>
    </div>
  );
}
