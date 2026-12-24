import { lazy, useState } from "react";
import Skeleton from "react-loading-skeleton";

import ChartBoundary from "../../../app/components/chart-boundary";
import { numberFormat } from "../../../app/utilities/format";
import { historySeconds } from "../activity-history";
import type { NetworkActivity } from "../use-network-activity";

const ActivityChart = lazy(() => import("./activity-chart"));
const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 1,
});
const loadingChart = <Skeleton height={270} />;

type ActivityFeed = NetworkActivity["contracts"] | NetworkActivity["tps"];
type Series = NonNullable<NetworkActivity["contracts"]>["series"];
const Explorer = ({
  activity: { tps, contracts, connection },
  showChart,
}: {
  activity: NetworkActivity;
  showChart: boolean;
}) => {
  const [mode, setMode] = useState<"contracts" | "tps">("contracts");
  const [hidden, setHidden] = useState(() => new Set<string>());
  const [highlighted, setHighlighted] = useState<string>();
  if (connection === "Disconnected") {
    return (
      <p className="home-offline">Waiting for the live feed to reconnect.</p>
    );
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
    <section className="home-activity" aria-label="Network activity">
      <div className="home-chart-heading">
        <ChartModes byContract={byContract} setMode={setMode} />
        {feed?.time != null && <span>Last {historySeconds} seconds</span>}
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
  return (
    <div
      className="home-contracts"
      role="group"
      aria-label="Toggle contract lines"
    >
      <div>
        <strong>Contract</strong>
        <span>Actions/s</span>
        <span>{feed.time === null ? "Actions" : "Reported"}</span>
      </div>
      {series.map(({ name, color, symbol, total, share, points }) => {
        const percentage =
          share > 0 && share < 0.001 ? "<0.1%" : percent.format(share);
        const last = points[points.length - 1]?.[1];
        return (
          <button
            type="button"
            key={name}
            aria-pressed={!hidden.has(name)}
            aria-label={`${name}, ${numberFormat(total)} reported actions, ${percentage} of all reported actions, ${last == null ? "no latest sample" : numberFormat(last) + " actions per second"}`}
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
  return (
    <div className="home-chart-modes" role="group" aria-label="Activity chart">
      <button
        type="button"
        aria-pressed={byContract}
        onClick={() => setMode("contracts")}
      >
        Contract Activity
      </button>
      <button
        type="button"
        aria-pressed={!byContract}
        onClick={() => setMode("tps")}
      >
        Network TPS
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
      ? "Contract updates delayed"
      : contracts
        ? "No recent TPS samples"
        : "TPS updates delayed";
  else if (series && !hasSeries) message = "No contract activity reported yet.";
  else if (feed && feed.time === null)
    message = "No timestamp for this sample.";
  else if (hasSeries && series.every(({ name }) => hidden.has(name)))
    message = "Select a contract to show its activity.";
  return message;
}
