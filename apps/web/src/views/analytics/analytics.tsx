import { useQuery } from "@tanstack/react-query";
import { use, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router";

import config from "../../app/config";
import { SocketContextProvider } from "../../app/contexts/socket-provider";
import { WalletContext } from "../../app/contexts/wallet-context";
import { numberFormatter, useTranslation } from "../../app/i18n";
import { formatTimestamp } from "../../app/utilities/date";
import { numberFormat } from "../../app/utilities/format";
import { historySeconds } from "../home/activity-history";
import {
  count,
  useNetworkActivity,
  type NetworkActivity,
} from "../home/use-network-activity";
import {
  loadHistory,
  metrics,
  ranges,
  type Interval,
  type Range,
} from "./history";

import "./analytics.css";

const averageFormat = numberFormatter({ maximumFractionDigits: 2 });

function SampleCoverage({
  activity,
  observed,
}: {
  activity: NetworkActivity;
  observed: number;
}) {
  const { t } = useTranslation();
  const { connection, tps } = activity;
  if (connection === "Disconnected") return t("home.offline");
  if (connection === "Connecting") return t("home.connecting");
  if (tps === undefined) return t("analytics.waiting");
  if (!tps) return t("home.noRecentTpsSamples");
  if (tps.time == null) return t("home.noTimestampForThisSample");
  return t("analytics.sampleCoverage", {
    observed: numberFormat(observed),
    seconds: numberFormat(historySeconds),
    time: formatTimestamp(tps.time, "PP HH:mm:ss", true),
  });
}

function LiveSamples() {
  const { t } = useTranslation();
  const activity = useNetworkActivity();
  const [snapshot, setSnapshot] = useState<NetworkActivity>();
  const display = snapshot ?? activity;
  const { tps, head } = display;
  const samples =
    tps?.points
      .slice(-historySeconds)
      .flatMap(([, value]) => (value == null ? [] : [value])) ?? [];
  const average = samples.length
    ? samples.reduce((sum, value) => sum + value, 0) / samples.length
    : null;
  const blocks = [
    ["home.headBlock", count(head?.head_block_num)],
    ["home.lastIrreversible", count(head?.last_irreversible_block_num)],
  ] as const;

  return (
    <section aria-labelledby="live-heading">
      <div className="analytics-heading">
        <h2 id="live-heading">
          {snapshot ? t("analytics.paused") : t("analytics.live")}
        </h2>
        <div className="analytics-controls">
          <Link to="/transactions">{t("transactions.liveTransactions")}</Link>
          <button
            type="button"
            onClick={() => setSnapshot(snapshot ? undefined : activity)}
          >
            {snapshot ? t("transactions.resume") : t("transactions.pause")}
          </button>
        </div>
      </div>
      <dl>
        <div>
          <dt>{t("analytics.latest")}</dt>
          <dd>{tps ? numberFormat(tps.value) : "—"}</dd>
        </div>
        <div>
          <dt>{t("analytics.average")}</dt>
          <dd>{average == null ? "—" : averageFormat.format(average)}</dd>
        </div>
        <div>
          <dt>{t("analytics.peak")}</dt>
          <dd>{samples.length ? numberFormat(Math.max(...samples)) : "—"}</dd>
        </div>
        {blocks.map(([label, height]) => (
          <div key={label}>
            <dt>{t(label)}</dt>
            <dd>
              {height == null ? (
                "—"
              ) : (
                <Link to={`/block/${height}`}>{numberFormat(height)}</Link>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div className="analytics-note">
        <SampleCoverage activity={display} observed={samples.length} />
      </div>
    </section>
  );
}

function HistoryTable({ rows, hourly }: { rows: Interval[]; hourly: boolean }) {
  const { t } = useTranslation();
  const unavailable = (
    <span role="img" aria-label={t("common.unavailable")}>
      —
    </span>
  );
  const summaries = metrics.map((key) => {
    const values = rows.map((row) => row[key]).filter((v) => v != null);
    return {
      key,
      count: values.length,
      total: values.reduce((sum, value) => sum + value, 0),
      max: Math.max(1, ...values),
    };
  });
  const maximum = Math.max(...summaries.map(({ max }) => max));
  return (
    <>
      <table aria-labelledby="history-heading">
        <thead>
          <tr>
            <th scope="col">{t("analytics.start")}</th>
            {summaries.map(({ key, count }) => (
              <th scope="col" key={key}>
                {key === "transactions"
                  ? t("analytics.estimatedTransactions")
                  : t("common.actions")}
                <span>
                  {t("analytics.coverage", {
                    available: numberFormat(count),
                    total: numberFormat(rows.length),
                  })}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.start}>
              <th scope="row">
                {formatTimestamp(
                  row.start,
                  hourly ? "MMM d, HH:mm" : "MMM d",
                  true,
                )}
              </th>
              {metrics.map((key) => {
                const value = row[key];
                return (
                  <td key={key}>
                    {value == null ? (
                      unavailable
                    ) : (
                      <div className="analytics-value">
                        <span className="analytics-track" aria-hidden="true">
                          <span
                            style={{ width: `${(value / maximum) * 100}%` }}
                          />
                        </span>
                        {numberFormat(value)}
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{t("analytics.total")}</th>
            {summaries.map(({ key, count, total }) => (
              <td key={key}>{count ? numberFormat(total) : unavailable}</td>
            ))}
          </tr>
        </tfoot>
      </table>
      {summaries.some(({ count }) => count < rows.length) && (
        <div className="analytics-note">{t("analytics.gaps")}</div>
      )}
      <div className="analytics-note">{t("analytics.estimate")}</div>
    </>
  );
}

function HistoricalActivity() {
  const { t } = useTranslation();
  const endpoint = use(WalletContext)?.networkEndpoints.historyV2Endpoint;
  const [range, setRange] = useState<Range>("7d");
  const [now, setNow] = useState(Date.now);
  const { step, count, period } = ranges[range];
  const end = Math.floor(now / step) * step;
  const hourly = period === "1h";
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["network-activity", config.network, endpoint, range, end],
    queryFn: ({ signal, client, queryKey }) =>
      loadHistory(
        endpoint,
        range,
        end,
        signal,
        client.getQueryData<Interval[]>(queryKey),
      ),
    enabled: !!endpoint,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const hasData = data?.some(
    (row) => row.transactions != null || row.actions != null,
  );

  return (
    <section aria-labelledby="history-heading">
      <div className="analytics-heading">
        <h2 id="history-heading">{t("analytics.history")}</h2>
        <div
          className="analytics-controls"
          role="group"
          aria-label={t("analytics.range")}
        >
          {(Object.keys(ranges) as Range[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === range}
              onClick={() => {
                setNow(Date.now());
                setRange(key);
              }}
            >
              {t(`analytics.${key}`)}
            </button>
          ))}
          <button
            type="button"
            disabled={isFetching || !endpoint}
            onClick={() => {
              const time = Date.now();
              setNow(time);
              if (Math.floor(time / step) * step === end) void refetch();
            }}
          >
            {hasData || isFetching ? t("common.refresh") : t("common.retry")}
          </button>
        </div>
      </div>
      <div className="analytics-note">
        {t(hourly ? "analytics.hourly" : "analytics.daily", {
          start: formatTimestamp(end - count * step, "PP HH:mm", true),
          end: formatTimestamp(end, "PP HH:mm", true),
        })}
      </div>
      <div role="status">
        {isFetching
          ? t("analytics.loading")
          : !hasData
            ? t("analytics.missing")
            : data.some((row) => row.cached) && t("analytics.cached")}
      </div>
      {hasData && <HistoryTable rows={data} hourly={hourly} />}
      <div className="analytics-note">
        {endpoint && t("analytics.source", { endpoint })}{" "}
        <Link to="/settings/network">{t("settings.networkSettings")}</Link>
      </div>
    </section>
  );
}

export default function Analytics() {
  const { t } = useTranslation();
  return (
    <div className="cont_sec network-analytics">
      <Helmet>
        <title>{t("analytics.pageTitle")}</title>
      </Helmet>
      <div className="analytics-heading">
        <h1>{t("analytics.title")}</h1>
        <span>
          {config.network_type === "testnet"
            ? t("navigation.waxTestnet")
            : t("navigation.waxMainnet")}
        </span>
      </div>
      <SocketContextProvider>
        <LiveSamples />
      </SocketContextProvider>
      <HistoricalActivity />
    </div>
  );
}
