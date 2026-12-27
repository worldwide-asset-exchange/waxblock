import { useState } from "react";

import config from "../../../app/config";
import { numberFormatter, useTranslation } from "../../../app/i18n";
import { formatTimestamp } from "../../../app/utilities/date";
import { numberFormat } from "../../../app/utilities/format";
import { formatUnits } from "./format";
import type { Analytics } from "./history";

export type Metric = "transactions" | "actions" | "transfers" | "net";
type Bucket = Analytics["buckets"][number];
type Field = Exclude<Metric, "transfers"> | "incoming" | "outgoing";
const compact = numberFormatter({
  notation: "compact",
  maximumFractionDigits: 2,
});
const unit = 10 ** config.token_precision;

function value(bucket: Bucket, field: Field) {
  const amount = bucket[field];
  return typeof amount === "number"
    ? numberFormat(amount)
    : formatUnits(amount, field === "net");
}

// Bar geometry is approximate. Tooltips and the accessible table keep the exact units.
function scaleFor(buckets: Bucket[], fields: Field[], signed: boolean) {
  const maximum = Math.max(
    1,
    ...buckets.flatMap((bucket) =>
      fields.map((field) => Math.abs(Number(bucket[field]))),
    ),
  );
  const divisions = signed ? 2 : Math.min(4, maximum);
  const magnitude = 10 ** Math.floor(Math.log10(maximum / divisions));
  const step = Math.max(
    1,
    Math.ceil(maximum / divisions / magnitude) * magnitude,
  );
  return {
    peak: step * divisions,
    ticks: Array.from(
      { length: (signed ? 2 : 1) * divisions + 1 },
      (_, i) => (divisions - i) * step,
    ),
  };
}

export default function Activity({
  data,
  metric,
  setMetric,
}: {
  data: Analytics;
  metric: Metric;
  setMetric: (metric: Metric) => void;
}) {
  const { t } = useTranslation();

  const labels = {
    transactions: t("common.transactions"),
    actions: t("common.actions"),
    transfers: t("account.transfers"),
    net: t("account.netFlow"),
    incoming: t("account.received"),
    outgoing: t("account.sent"),
  };
  const fields: Field[] =
    metric === "transfers" ? ["incoming", "outgoing"] : [metric];
  const money = metric === "net" || metric === "transfers";
  const { buckets, start, coveredFrom } = data;
  const intervalLabel = (bucket: Bucket) => {
    if (bucket.end <= coveredFrom && !bucket.actions)
      return t("account.unscanned");
    if (bucket.start < coveredFrom) return t("account.partialHistory");
    return "";
  };
  return (
    <section className="analytics-activity">
      <div className="analytics-heading">
        <h3>{t("account.activity")}</h3>
        <div
          className="analytics-segments"
          role="group"
          aria-label={t("account.chartMetric")}
        >
          {(["transactions", "transfers", "net", "actions"] as const).map(
            (key) => (
              <button
                type="button"
                key={key}
                aria-pressed={metric === key}
                onClick={() => setMetric(key)}
              >
                {labels[key]}
              </button>
            ),
          )}
        </div>
      </div>
      <div className="analytics-legend">
        {fields.map((field) => (
          <span key={field} className={"series-" + field}>
            {labels[field]} {money && config.token_symbol}
          </span>
        ))}
        {coveredFrom > start && (
          <span className="series-unavailable">{t("account.unscanned")}</span>
        )}
      </div>
      <Plot
        key={`${metric}-${data.start}-${data.end}`}
        data={data}
        fields={fields}
        money={money}
        labels={labels}
        intervalLabel={intervalLabel}
      />
      <details>
        <summary>{t("account.intervalCounts")}</summary>
        <table className="analytics-intervals">
          <thead>
            <tr>
              <th scope="col">{t("account.intervalStart")}</th>
              {fields.map((field) => (
                <th scope="col" key={field}>
                  {labels[field]} {money && config.token_symbol}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {buckets.map((bucket) => (
              <tr key={bucket.start}>
                <th scope="row">
                  {formatTimestamp(bucket.start, "PP HH:mm", true)}{" "}
                  <span>{intervalLabel(bucket)}</span>
                </th>
                {fields.map((field) => (
                  <td key={field}>
                    <bdi dir="ltr">
                      {bucket.end <= coveredFrom && !bucket.actions
                        ? "—"
                        : value(bucket, field)}
                    </bdi>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

function Plot({
  data,
  fields,
  money,
  labels,
  intervalLabel,
}: {
  data: Analytics;
  fields: Field[];
  money: boolean;
  labels: Record<Field, string>;
  intervalLabel: (bucket: Bucket) => string;
}) {
  const { t } = useTranslation();
  const { buckets, start, end, coveredFrom } = data;
  const signed = fields[0] === "net";
  const { peak, ticks } = scaleFor(buckets, fields, signed);
  const [index, setIndex] = useState(buckets.length - 1);
  const [active, setActive] = useState(false);
  const current = buckets[index];
  // The last interval may be shorter than the others for a custom range.
  const last = buckets[buckets.length - 1];
  const missing =
    coveredFrom <= last.start
      ? (coveredFrom - start) / (data.interval * buckets.length)
      : 1 - (end - coveredFrom) / ((end - last.start) * buckets.length);
  const stamp = (time: number) => formatTimestamp(time, "MMM d HH:mm", true);
  const description = [
    t("account.analyticsWindow", {
      start: stamp(current.start),
      end: stamp(current.end),
    }),
    intervalLabel(current),
  ];
  if (current.end > coveredFrom || current.actions) {
    for (const field of fields)
      description.push(
        labels[field] +
          " " +
          value(current, field) +
          (money ? " " + config.token_symbol : ""),
      );
  }
  const position = (index + 0.5) / buckets.length;
  return (
    <div className="analytics-plot" dir="ltr">
      <div className="analytics-ticks" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick}>
            {money
              ? Math.abs(tick) >= unit * 10000
                ? compact.format(tick / unit)
                : formatUnits(BigInt(tick))
              : numberFormat(tick)}
          </span>
        ))}
      </div>
      <div className="analytics-bars">
        {ticks.map((tick, i) => (
          <span
            aria-hidden="true"
            key={tick}
            className={tick === 0 ? "zero" : ""}
            style={{ top: (100 * i) / (ticks.length - 1) + "%" }}
          />
        ))}
        {missing > 0 && (
          <div
            className="analytics-unavailable"
            style={{ width: 100 * missing + "%" }}
          />
        )}
        {buckets.map((bucket, i) => (
          <div
            key={bucket.start}
            className="analytics-bin"
            aria-hidden="true"
            data-active={active && i === index}
          >
            {fields.map((field) => {
              const amount = Number(bucket[field]);
              return (
                amount !== 0 && (
                  <span
                    key={field}
                    className={"series-" + field}
                    style={{
                      height:
                        (Math.abs(amount) / peak) * (signed ? 50 : 100) + "%",
                      bottom: signed && amount > 0 ? "50%" : undefined,
                      top: amount < 0 ? "50%" : undefined,
                    }}
                    data-negative={amount < 0}
                  />
                )
              );
            })}
          </div>
        ))}
        <input
          type="range"
          style={
            { "--bin-width": 100 / buckets.length + "%" } as React.CSSProperties
          }
          min={0}
          max={buckets.length - 1}
          value={index}
          aria-label={t("account.inspectInterval")}
          aria-valuetext={description.filter(Boolean).join(", ")}
          onChange={(event) => {
            setIndex(Number(event.target.value));
            setActive(true);
          }}
          onPointerMove={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            if (!bounds.width) return;
            setIndex(
              Math.max(
                0,
                Math.min(
                  buckets.length - 1,
                  Math.floor(
                    ((event.clientX - bounds.left) / bounds.width) *
                      buckets.length,
                  ),
                ),
              ),
            );
            setActive(true);
          }}
          onPointerDown={() => setActive(true)}
          onFocus={() => setActive(true)}
          onBlur={() => setActive(false)}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") setActive(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setActive(false);
          }}
        />
        {active && (
          <div
            className="analytics-tip"
            dir="auto"
            aria-hidden="true"
            style={{
              left: 100 * position + "%",
              transform: "translateX(-" + 100 * position + "%)",
            }}
          >
            {description.filter(Boolean).map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
        )}
      </div>
      <TimeAxis data={data} />
    </div>
  );
}
function TimeAxis({ data }: { data: Analytics }) {
  const { buckets, start, end } = data;
  const divisions = Math.min(buckets.length, 4);
  const axisPattern =
    data.interval < 86400000
      ? "HH:mm"
      : buckets.length < 4
        ? "MMM d HH:mm"
        : end - start > 365 * 86400000
          ? "MMM yyyy"
          : "MMM d";

  return (
    <div className="analytics-axis" aria-hidden="true">
      {Array.from({ length: divisions + 1 }, (_, i) => {
        const point = (buckets.length * i) / divisions;
        const time = i === divisions ? end : start + point * data.interval;
        return (
          <span key={time}>{formatTimestamp(time, axisPattern, true)}</span>
        );
      })}
    </div>
  );
}
