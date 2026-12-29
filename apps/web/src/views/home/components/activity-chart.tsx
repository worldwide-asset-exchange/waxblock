import {
  type ChartRenderContext,
  areaY,
  defineChart,
  lineY,
  text,
} from "@tanstack/charts";
import { d3Curve } from "@tanstack/charts/d3/shape";
import { Chart } from "@tanstack/charts/react";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { curveMonotoneX } from "d3-shape";
import { memo, useRef } from "react";

import { translate, useTranslation } from "../../../app/i18n";
import { formatTimestamp } from "../../../app/utilities/date";
import { numberFormat } from "../../../app/utilities/format";
import { historySeconds } from "../activity-history";
import type { NetworkActivity } from "../use-network-activity";
import { activityChartHeight } from "./chart-skeleton";

const curve = d3Curve(curveMonotoneX);
const markers = {
  circle: "●",
  diamond: "◆",
  square: "■",
  triangle: "▲",
  "triangle-down": "▼",
};

type ActivityChartProps = {
  feed: NonNullable<NetworkActivity["contracts"] | NetworkActivity["tps"]>;
  hidden: ReadonlySet<string>;
  highlighted?: string;
};

function ActivityChart({ feed, hidden, highlighted }: ActivityChartProps) {
  const { t } = useTranslation();

  const { contracts, unit, data, channels, times, axis, max } = chartSeries({
    feed,
    hidden,
    highlighted,
  });
  const time = feed.time;
  const end = times.length > 1 ? time - 500 : time;
  const scrollRef = useRef({
    time,
    animations: [] as Animation[],
    distance: 0,
  });

  // Pan all time-dependent SVG layers together.
  // Reprojecting every sample on each animation frame is expensive on busy feeds.
  function scroll({ svg, scene }: ChartRenderContext) {
    svg.style.overflow = "hidden";
    const previous = scrollRef.current;
    if (previous.time === time) return;
    const progress =
      previous.animations[0]?.effect?.getComputedTiming().progress ?? 1;
    previous.animations.forEach((animation) => animation.cancel());
    const animations: Animation[] = [];
    // Carry over unfinished motion for short batches, but don't replay a backlog.
    const seconds = (time - previous.time) / 1000;
    const step = scene.chart.width / historySeconds;
    const remaining = Math.min(step, previous.distance * (1 - progress));
    const distance = step * seconds + remaining;
    scrollRef.current = { time, animations, distance };
    if (
      seconds <= 0 ||
      seconds > 3 ||
      !svg.animate ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;

    const timing = {
      duration: 450,
      easing: "linear",
      fill: "backwards",
    } as const;
    for (const layer of svg.querySelectorAll(
      '.ts-chart__marks > g, .ts-chart__focus-layer, [data-ts-key^="x-tick"], [data-ts-key^="x-grid"]',
    )) {
      animations.push(
        layer.animate(
          [{ translate: distance + "px" }, { translate: "0px" }],
          timing,
        ),
      );
    }
  }
  const definition = defineChart({
    clip: true,
    margin: { left: 58, right: 2 },
    marks: [
      areaY(data, {
        ...channels,
        y1: 0,
        curve,
        fill: (d) => d.stroke,
        fillOpacity: 0.2,
      }),
      lineY(data, {
        ...channels,
        id: "trend",
        curve,
        stroke: (d) => d.stroke,
        strokeWidth: 2.15,
      }),
      text(
        data.filter((d) => d.value != null),
        {
          ...channels,
          text: (d) => markers[d.symbol],
          fill: (d) => d.stroke,
          fontSize: 9,
        },
      ),
    ],
    scales: {
      x: {
        // Leave the newest half-step outside the clip so the next segment
        // already crosses the boundary before the animation starts.
        scale: scaleLinear().domain([end - historySeconds * 1000, end]),
        axis: {
          ...axis,
          ticks: {
            line: false,
            values: times.filter(
              (tick) =>
                tick <= end &&
                tick >= end - historySeconds * 1000 &&
                (times.length <= 12 || tick % 5000 === 0),
            ),
            format: (time) => formatTimestamp(time, "mm:ss", true),
          },
        },
      },
      y: {
        scale: scaleLinear().domain([0, max]),
        nice: 5,
        grid: { strokeDasharray: "4 5", strokeOpacity: 0.8 },
        axis: {
          ...axis,
          ticks: {
            line: false,
            count: Math.min(max, 5),
            format: numberFormat,
          },
        },
      },
    },
    theme: {
      foreground: "#e2e1ff",
      muted: "#c5c5e0",
      grid: "#2b2b52",
      background: "transparent",
    },
    focus: "group-x",
    tooltip: {
      use: tooltip,
      content: (points) => ({
        title: `${formatTimestamp(points[0].xValue, "HH:mm:ss", true)} UTC`,
        rows: points
          .filter(({ datum }) => datum.value != null)
          .map(({ datum }) => ({
            label: datum.name,
            value: `${numberFormat(datum.value)} ${unit}`,
            color: datum.color,
          })),
      }),
    },
  });

  return (
    <Chart
      definition={definition}
      onRender={scroll}
      height={activityChartHeight}
      ariaLabel={
        contracts
          ? t("home.contractActionsPerSecond")
          : t("home.networkTransactionsPerSecond")
      }
      ariaDescription={t("home.chartInstructions")}
    />
  );
}

export default memo(ActivityChart);

function chartSeries({ feed, hidden, highlighted }: ActivityChartProps) {
  const contracts = "series" in feed;
  const unit = contracts ? translate("home.actionsPerSecond") : "TPS";
  const series = contracts
    ? feed.series.filter(({ name }) => !hidden.has(name))
    : [
        {
          name: translate("common.network"),
          color: "#a494ff",
          symbol: "circle" as const,
          points: feed.points,
        },
      ];
  const active = series.find(({ name }) => name === highlighted);
  const data = series.flatMap(({ name, color, symbol, points }) =>
    // An omitted contract contributes nothing to the reported totals. Keep
    // the null for tooltips and markers so it is distinct from a measured zero.
    points
      .filter(([, value]) => contracts || value !== null)
      .map(([time, value]) => ({
        time,
        value,
        plotted: value ?? 0,
        symbol,
        name,
        color,
        stroke:
          active && active.name !== name
            ? `color-mix(in srgb, ${color} 28%, transparent)`
            : color,
      })),
  );
  const channels = { x: "time", y: "plotted", z: "name", key: "time" } as const;
  const times = series[0].points.map(([time]) => time);
  const axis = { line: false, tickLabels: { fontSize: 12 } };
  const max = Math.max(1, ...data.map(({ value }) => value ?? 0));
  return {
    contracts,
    unit,
    data,
    channels,
    times,
    axis,
    max,
  };
}
