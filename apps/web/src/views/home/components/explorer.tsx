import { lazy, useState } from "react";

import ChartBoundary from "../../../app/components/chart-boundary";
import { translate, useTranslation, numberFormatter } from "../../../app/i18n";
import { numberFormat } from "../../../app/utilities/format";
import { historySeconds } from "../activity-history";
import type { NetworkActivity } from "../use-network-activity";
import { activityChartHeight, ChartSkeleton } from "./chart-skeleton";

const ActivityChart = lazy(() => import("./activity-chart"));
const percent = numberFormatter({
  style: "percent",
  maximumFractionDigits: 1,
});
const loadingChart = <ChartSkeleton height={activityChartHeight} />;

type ActivityFeed = NetworkActivity["contracts"] | NetworkActivity["tps"];
type Series = NonNullable<NetworkActivity["contracts"]>["series"];
const Explorer = ({
  activity: { tps, contracts, connection },
  showChart,
}: {
  activity: NetworkActivity;
  showChart: boolean;
}) => {
  const { t } = useTranslation();

  const [mode, setMode] = useState<"contracts" | "tps">("contracts");
  const [hidden, setHidden] = useState(() => new Set<string>());
  const [highlighted, setHighlighted] = useState<string>();
  if (connection === "Disconnected") {
    return <p className="home-offline">{t("home.offline")}</p>;
  }

  const byContract = mode === "contracts";
  const feed = byContract ? contracts : tps;
  const series = byContract ? contracts?.series : undefined;
  const hasSeries = !!series?.length;
  const toggle = (name: string) => {
    const next = new Set(hidden);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setHidden(next);
  };

  const message = activityMessage({
    feed,
    byContract,
    contracts,
    series,
    hasSeries,
    hidden,
  });
  return (
    <section className="home-activity" aria-label={t("home.networkActivity")}>
      <div className="home-chart-heading">
        <ChartModes byContract={byContract} setMode={setMode} />
        {feed?.time != null && (
          <span>{t("home.timeWindow", { count: historySeconds })}</span>
        )}
      </div>
      <div className="home-plot">
        <div className="home-trend">
          {message ? (
            <p role="status">{message}</p>
          ) : showChart && feed ? (
            <ChartBoundary loading={loadingChart}>
              <ActivityChart
                key={mode}
                feed={feed}
                hidden={hidden}
                highlighted={byContract ? highlighted : undefined}
              />
            </ChartBoundary>
          ) : (
            loadingChart
          )}
        </div>
        {hasSeries && (
          <ContractLegend
            feed={feed}
            series={series}
            hidden={hidden}
            setHighlighted={setHighlighted}
            toggle={toggle}
          />
        )}
      </div>
    </section>
  );
};

export default Explorer;

function ContractLegend({
  feed,
  series,
  hidden,
  setHighlighted,
  toggle,
}: {
  feed: ActivityFeed;
  series: Series;
  hidden: Set<string>;
  setHighlighted: (name?: string) => void;
  toggle: (name: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <div
      className="home-contracts"
      role="group"
      aria-label={t("home.toggleContractLines")}
    >
      <div>
        <strong>{t("common.contract")}</strong>
        <span>{t("home.actionsS")}</span>
        <span>
          {feed.time === null ? t("common.actions") : t("home.reported")}
        </span>
      </div>
      {series.map(({ name, color, symbol, total, share, points }) => {
        const percentage =
          share > 0 && share < 0.001
            ? "<" + percent.format(0.001)
            : percent.format(share);
        const last = points[points.length - 1]?.[1];
        return (
          <button
            type="button"
            key={name}
            aria-pressed={!hidden.has(name)}
            aria-label={t("home.contractSummary", {
              name,
              total: numberFormat(total),
              percentage,
              rate:
                last == null
                  ? t("home.noSample")
                  : t("home.rate", { value: numberFormat(last) }),
            })}
            disabled={feed.time === null}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") setHighlighted(name);
            }}
            onPointerLeave={() => setHighlighted(undefined)}
            onFocus={(event) => {
              if (event.currentTarget.matches(":focus-visible"))
                setHighlighted(name);
            }}
            onBlur={() => setHighlighted(undefined)}
            onClick={() => toggle(name)}
          >
            <span
              data-marker={symbol}
              style={{ backgroundColor: color }}
              aria-hidden="true"
            />
            <span>{name}</span>
            <span>{last == null ? "—" : numberFormat(last)}</span>
            <span className="home-reported">
              <strong>{numberFormat(total)}</strong> <span>{percentage}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function ChartModes({
  byContract,
  setMode,
}: {
  byContract: boolean;
  setMode: (mode: "contracts" | "tps") => void;
}) {
  const { t } = useTranslation();

  return (
    <div
      className="home-chart-modes"
      role="group"
      aria-label={t("home.activityChart")}
    >
      <button
        type="button"
        aria-pressed={byContract}
        onClick={() => setMode("contracts")}
      >
        {t("home.contractActivity")}
      </button>
      <button
        type="button"
        aria-pressed={!byContract}
        onClick={() => setMode("tps")}
      >
        {t("home.networkTps")}
      </button>
    </div>
  );
}

function activityMessage({
  feed,
  byContract,
  contracts,
  series,
  hasSeries,
  hidden,
}: {
  feed: ActivityFeed;
  byContract: boolean;
  contracts: NetworkActivity["contracts"];
  series: Series;
  hasSeries: boolean;
  hidden: Set<string>;
}) {
  let message: string;
  if (feed === null)
    message = byContract
      ? translate("home.contractUpdatesDelayed")
      : contracts
        ? translate("home.noRecentTpsSamples")
        : translate("home.tpsUpdatesDelayed");
  else if (series && !hasSeries)
    message = translate("home.noContractActivityReportedYet");
  else if (feed && feed.time === null)
    message = translate("home.noTimestampForThisSample");
  else if (hasSeries && series.every(({ name }) => hidden.has(name)))
    message = translate("home.selectContract");
  return message;
}
