import { areaY, crosshair, defineChart, lineY } from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scaleUtc } from "@tanstack/charts/scales/time";
import { tooltip } from "@tanstack/charts/tooltip";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { memo, useState } from "react";
import Skeleton from "react-loading-skeleton";
import { Link } from "react-router";

import { numberFormatter, useTranslation } from "../../../app/i18n";
import { positivePrice } from "../../../app/utilities/account-prices";
import { formatTimestamp } from "../../../app/utilities/date";
import {
  getPriceHistory,
  ranges,
  type Days,
  type Quote,
} from "../price-history";

import "./price-chart.css";

const price = numberFormatter({
  style: "currency",
  currency: "USD",
  currencyDisplay: "narrowSymbol",
  minimumFractionDigits: 6,
  maximumFractionDigits: 8,
});
const percent = numberFormatter({
  style: "percent",
  signDisplay: "exceptZero",
  minimumFractionDigits: 2,
});
const axisPrice = numberFormatter({
  style: "currency",
  currency: "USD",
  currencyDisplay: "narrowSymbol",
  minimumFractionDigits: 4,
  maximumFractionDigits: 8,
});
const refresh = 5 * 60_000;
const timestamp = (time: number) =>
  formatTimestamp(time, "PP HH:mm", true) + " UTC";

function PriceChart({
  paused = false,
  spot,
  change24h,
}: {
  paused?: boolean;
  spot?: number;
  change24h?: number;
}) {
  const { t } = useTranslation();
  const [days, setDays] = useState<Days>(1);
  const labels = {
    1: t("home.priceDay"),
    7: t("home.priceWeek"),
    30: t("home.priceMonth"),
    365: t("home.priceYear"),
  };
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["wax-usd-history", days],
    queryFn: ({ signal }) => getPriceHistory(days, signal),
    staleTime: refresh,
    refetchInterval: paused ? false : refresh,
    refetchOnReconnect: !paused,
    retry: false,
  });
  const points = data?.points;
  const last = points?.[points.length - 1];
  const value = last?.usd ?? positivePrice(spot);
  const change = last
    ? (last.usd - points[0].usd) / points[0].usd
    : Number.isFinite(change24h)
      ? change24h / 100
      : undefined;
  const label = t("home.priceHistory", { symbol: "WAX" });

  return (
    <section className="home-price" aria-label={label}>
      <div className="price-history">
        <div className="home-chart-heading">
          <div className="price-quote">
            <h2 dir="ltr">
              <Link
                className="price-pair"
                to="/tokens/WAX-wax-eosio.token#pools"
                title={t("tokens.tokenDetails")}
              >
                <img
                  src="/common/images/wax-token-icon-waxp.png"
                  width={22}
                  height={22}
                  alt=""
                />
                WAX <span>/ USD</span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
            </h2>
            <strong>{value ? price.format(value) : "—"}</strong>
            {value && Number.isFinite(change) && (
              <bdi dir="ltr" data-trend={change < 0 ? "down" : "up"}>
                {percent.format(change)} · {labels[data ? days : 1]}
              </bdi>
            )}
          </div>
          <div
            className="price-ranges"
            role="group"
            aria-label={t("home.priceRange")}
          >
            {ranges.map((range) => (
              <button
                type="button"
                key={range}
                aria-pressed={range === days}
                onClick={() => setDays(range)}
              >
                {labels[range]}
              </button>
            ))}
          </div>
        </div>
        {data ? (
          <>
            <div className="home-trend">
              <PricePlot key={days} points={points} days={days} label={label} />
            </div>
            <div className="price-details">
              <span>
                {formatTimestamp(points[0].time, "PP HH:mm", true)} –{" "}
                {timestamp(last.time)}
              </span>
              {isError && <span role="status">{t("home.historyDelayed")}</span>}
              <a
                href={
                  data.source === "CoinGecko"
                    ? "https://www.coingecko.com/en/coins/wax"
                    : "https://defillama.com/"
                }
                target="_blank"
                rel="noreferrer"
              >
                {t("home.priceSource", { source: data.source })}
              </a>
            </div>
          </>
        ) : isPending ? (
          <Skeleton height={232} />
        ) : (
          <div className="price-unavailable" role="status">
            {t("home.historyUnavailable")}
            <button type="button" onClick={() => void refetch()}>
              {t("common.retry")}
            </button>
          </div>
        )}
      </div>
      <PriceConverter rate={value} />
    </section>
  );
}

export default memo(PriceChart);

function PriceConverter({ rate }: { rate?: number }) {
  const { t } = useTranslation();
  const [{ currency, amount }, setInput] = useState({
    currency: "WAX",
    amount: "1",
  });
  const input = Number(amount.replace(",", "."));
  const result = currency === "WAX" ? input * rate : input / rate;
  const converted =
    amount && Number.isFinite(result)
      ? result.toLocaleString("en-US", {
          useGrouping: false,
          ...(currency === "WAX"
            ? { maximumSignificantDigits: 15 }
            : { maximumFractionDigits: 8 }),
        })
      : "";

  return (
    <div className="price-converter">
      <h2>{t("home.priceConverter")}</h2>
      <div className="converter-fields" dir="ltr">
        {["WAX", "USD"].map((unit) => (
          <label key={unit}>
            <input
              inputMode="decimal"
              autoComplete="off"
              disabled={!rate}
              placeholder={rate ? "0" : "—"}
              value={currency === unit ? amount : converted}
              onChange={(event) => {
                const next = event.target.value;
                if (/^\d*[.,]?\d*$/.test(next))
                  setInput({ currency: unit, amount: next });
              }}
            />
            {unit}
          </label>
        ))}
      </div>
      {!rate && <span role="status">{t("common.usdUnavailable")}</span>}
    </div>
  );
}

const PricePlot = memo(function PricePlot({
  points,
  days,
  label,
}: {
  points: Quote[];
  days: Days;
  label: string;
}) {
  const { t } = useTranslation();
  const values = points.map((p) => p.usd);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const pad = (high - low) * 0.08 || low * 0.01;
  const floor = Math.max(0, low - pad);
  const color = values[values.length - 1] < values[0] ? "#ff968e" : "#63e2bd";
  const channels = {
    x: (p: Quote) => new Date(p.time),
    y: "usd",
    key: "time",
  } as const;
  const definition = defineChart({
    margin: { left: 76, right: 26, top: 8, bottom: 32 },
    gradients: [
      {
        id: "price",
        x1: 0,
        y1: 0,
        x2: 0,
        y2: 1,
        stops: [
          { offset: 0, color, opacity: 0.32 },
          { offset: 1, color, opacity: 0 },
        ],
      },
    ],
    marks: [
      decorative(
        areaY(points, {
          ...channels,
          y1: floor,
          fill: "url(#price)",
          fillOpacity: 1,
        }),
      ),
      lineY(points, { ...channels, stroke: color, strokeWidth: 2.2 }),
      crosshair({ y: false, stroke: "#c5c5e0", strokeDasharray: "4 4" }),
    ],
    scales: {
      x: {
        scale: scaleUtc,
        axis: {
          line: false,
          tickLabels: { fontSize: 12, thin: { minGap: 16 } },
          ticks: {
            line: false,
            count: days === 7 ? 7 : 12,
            format: (time) =>
              formatTimestamp(
                time,
                days === 1 ? "HH:mm" : days === 365 ? "MMM yy" : "MMM d",
                true,
              ),
          },
        },
      },
      y: {
        scale: scaleLinear().domain([floor, high + pad]),
        grid: { strokeDasharray: "4 5", strokeOpacity: 0.8 },
        axis: {
          line: false,
          tickLabels: { fontSize: 12 },
          ticks: { line: false, count: 4, format: axisPrice.format },
        },
      },
    },
    theme: {
      foreground: "#e2e1ff",
      muted: "#c5c5e0",
      grid: "#323257",
      background: "transparent",
    },
    focus: "group-x",
    maxFocusDistance: Infinity,
    tooltip: {
      use: tooltip,
      sticky: true,
      content: ([{ datum }]) => ({
        title: timestamp(datum.time),
        rows: [{ label: "WAX", value: price.format(datum.usd), color }],
      }),
    },
  });
  return (
    <Chart
      definition={definition}
      height={214}
      ariaLabel={label}
      ariaDescription={t("home.priceInstructions")}
    />
  );
});
