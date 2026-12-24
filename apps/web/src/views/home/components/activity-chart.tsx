import { areaY, defineChart, lineY, text } from "@tanstack/charts";
import { d3Curve } from "@tanstack/charts/d3/shape";
import { Chart } from "@tanstack/charts/react";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { curveMonotoneX } from "d3-shape";
import { memo } from "react";

import { formatTimestamp } from "../../../app/utilities/date";
import { numberFormat } from "../../../app/utilities/format";
import type { NetworkActivity } from "../use-network-activity";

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
  const {
    contracts,
    unit,
    featured,
    data,
    channels,
    times,
    tickInterval,
    axis,
    max,
  } = chartSeries({ feed, hidden, highlighted });
  const definition = defineChart({
    marks: [
      // Shade only the featured contract. Keep nulls to break the path.
      areaY(
        data.filter((d) => d.name === featured.name),
        {
          ...channels,
          y1: 0,
          curve,
          fill: contracts ? "url(#activity)" : featured.color,
          fillOpacity: contracts ? 1 : 0.18,
        },
      ),
      lineY(data, {
        ...channels,
        id: "trend",
        curve,
        stroke: (d) => d.stroke,
        strokeWidth: contracts ? 2.15 : 2.5,
      }),
      text(
        data.filter((d) => d.marker),
        {
          ...channels,
          text: (d) => markers[d.symbol],
          fill: (d) => d.stroke,
          fontSize: contracts ? 12 : 8,
        },
      ),
    ],
    gradients: contracts
      ? [
          {
            id: "activity",
            stops: [
              { offset: 0, color: featured.color, opacity: 0 },
              { offset: 1, color: featured.color, opacity: 0.26 },
            ],
          },
        ]
      : [],
    scales: {
      x: {
        scale: scaleLinear().domain([
          Math.min(times[0], feed.time - 1000),
          feed.time,
        ]),
        axis: {
          ...axis,
          ticks: {
            line: contracts ? false : undefined,
            values: times.filter(
              (time) => times.length <= 12 || time % tickInterval === 0,
            ),
            format: (time) => formatTimestamp(time, "mm:ss", true),
          },
        },
      },
      y: {
        scale: scaleLinear().domain([0, max]),
        nice: 5,
        grid: contracts ? { strokeDasharray: "4 5", strokeOpacity: 0.8 } : true,
        axis: {
          ...axis,
          ticks: {
            line: contracts ? false : undefined,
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
      background: contracts ? "transparent" : "#151534",
    },
    focus: "group-x",
    tooltip: {
      use: tooltip,
      content: (points) => ({
        title: `${formatTimestamp(points[0].xValue, "HH:mm:ss", true)} UTC`,
        rows: points.map(({ datum }) => ({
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
      height={270}
      ariaLabel={
        contracts
          ? "Contract actions per second"
          : "Network transactions per second"
      }
      ariaDescription="Gaps indicate missing samples. Use the arrow keys to inspect values by second."
    />
  );
}

export default memo(ActivityChart);

function chartSeries({ feed, hidden, highlighted }: ActivityChartProps) {
  const contracts = "series" in feed;
  const unit = contracts ? "actions/s" : "TPS";
  const series = contracts
    ? feed.series.filter(({ name }) => !hidden.has(name))
    : [
        {
          name: "Network",
          color: "#a494ff",
          symbol: "circle" as const,
          points: feed.points,
        },
      ];
  const active = series.find(({ name }) => name === highlighted);
  const featured = active ?? series[0];
  const data = series.flatMap(({ name, color, symbol, points }) =>
    points.map(([time, value], i) => ({
      time,
      value,
      name,
      color,
      symbol,
      stroke:
        active && active.name !== name
          ? `color-mix(in srgb, ${color} 28%, transparent)`
          : color,
      // Mark the end of each run, including observations surrounded by gaps.
      marker: !contracts || points[i + 1]?.[1] == null,
    })),
  );
  const channels = { x: "time", y: "value", z: "name", key: "time" } as const;
  const times = series[0].points.map(([time]) => time);
  const tickInterval = contracts && times.length > 35 ? 10_000 : 5_000;
  const axis = contracts ? { line: false, tickLabels: { fontSize: 12 } } : {};
  const max = Math.max(1, ...data.map(({ value }) => value ?? 0));
  return {
    contracts,
    unit,
    featured,
    data,
    channels,
    times,
    tickInterval,
    axis,
    max,
  };
}
