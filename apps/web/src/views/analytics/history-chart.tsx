import { areaY, crosshair, defineChart, lineY, text } from "@tanstack/charts";
import { d3Curve } from "@tanstack/charts/d3/shape";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { curveMonotoneX } from "d3-shape";

import { numberFormatter, useTranslation } from "../../app/i18n";
import { formatTimestamp } from "../../app/utilities/date";
import { numberFormat } from "../../app/utilities/format";
import type { Interval, metrics } from "./history";

const axisCount = numberFormatter({
  notation: "compact",
  maximumFractionDigits: 2,
});
const curve = d3Curve(curveMonotoneX);

type Series = {
  key: (typeof metrics)[number];
  label: string;
  color: string;
  marker: string;
};

export default function HistoryChart({
  rows,
  hourly,
  series,
}: {
  rows: Interval[];
  hourly: boolean;
  series: Series[];
}) {
  const { t } = useTranslation();
  // The table is newest first. Keep nulls in the paths to break each line independently.
  const intervals = [...rows].reverse();
  const times = intervals.map((row) => row.start);
  const data = series.flatMap(({ key, color, marker }) =>
    intervals.map((row) => ({
      key,
      color,
      marker,
      row,
      start: row.start,
      value: row[key],
    })),
  );
  const max = Math.max(1, ...data.map((point) => point.value ?? 0));
  const channels = { x: "start", y: "value", z: "key", key: "start" } as const;
  const definition = defineChart({
    margin: { left: 54, right: 28, top: 12, bottom: 32 },
    marks: [
      decorative(
        areaY(data, {
          ...channels,
          y1: 0,
          curve,
          fill: (d) => d.color,
          fillOpacity: 0.12,
        }),
      ),
      lineY(data, {
        ...channels,
        curve,
        stroke: (d) => d.color,
        strokeWidth: 2.15,
      }),
      decorative(
        text(
          data.filter((d) => d.value != null),
          {
            ...channels,
            text: (d) => d.marker,
            fill: (d) => d.color,
            fontSize: 10,
          },
        ),
      ),
      crosshair({ y: false, stroke: "#c5c5e0", strokeDasharray: "4 4" }),
    ],
    scales: {
      x: {
        scale: scaleLinear().domain([times[0], times[times.length - 1]]),
        axis: {
          line: false,
          tickLabels: { fontSize: 12, thin: { minGap: 12, priority: "ends" } },
          ticks: {
            line: false,
            values: times,
            format: (time) =>
              formatTimestamp(time, hourly ? "HH:mm" : "MMM d", true),
          },
        },
      },
      y: {
        scale: scaleLinear().domain([0, max]),
        nice: 5,
        grid: { strokeDasharray: "4 5", strokeOpacity: 0.8 },
        axis: {
          line: false,
          tickLabels: { fontSize: 12 },
          ticks: {
            line: false,
            count: Math.min(max, 5),
            format: axisCount.format,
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
    maxFocusDistance: Infinity,
    tooltip: {
      use: tooltip,
      sticky: true,
      content: ([{ datum }]) => ({
        title:
          formatTimestamp(datum.start, hourly ? "PP HH:mm" : "PP", true) +
          " UTC",
        rows: series.map(({ key, label, color }) => ({
          label,
          color,
          value:
            datum.row[key] == null
              ? t("common.unavailable")
              : numberFormat(datum.row[key]),
        })),
      }),
    },
  });
  return (
    <div className="analytics-chart">
      <Chart
        definition={definition}
        height={270}
        ariaLabel={t("analytics.history")}
        ariaDescription={t("home.chartInstructions")}
      />
    </div>
  );
}
