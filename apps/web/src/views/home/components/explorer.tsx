import type {
  ChartOptions,
  HighchartsReactRefObject,
} from "../../../app/utilities/highcharts";
import {
  lazy,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import Skeleton from "react-loading-skeleton";
import ChartBoundary from "../../../app/components/chart-boundary";
import { SocketContext } from "../../../app/contexts/socket-context";
import { numberFormat } from "../../../app/utilities/format";

const Chart = lazy(() =>
  import("../../../app/utilities/highcharts").then(({ Chart }) => ({
    default: Chart,
  })),
);

type DappActivitySample = {
  timestamp: string;
  data: { name: string; count: number }[];
};

const sampleLimit = 10;

const appendSamples = (
  chart: HighchartsReactRefObject["chart"],
  samples: DappActivitySample[],
) => {
  const names = chart.series.map(({ name }) => name);
  const counts: number[] = [];
  for (const sample of samples) {
    const timestamp = new Date(`${sample.timestamp}Z`).getTime();
    const dapps = [...sample.data].sort((a, b) =>
      a.name.toLowerCase() > b.name.toLowerCase() ? 1 : -1,
    );
    chart.series.forEach((series, index) => {
      const dapp = dapps[index];
      names[index] = dapp?.name ?? names[index];
      counts[index] = dapp?.count ?? 0;
      series.addPoint({ x: timestamp, y: counts[index] }, false, true);
    });
  }

  chart.series
    .map((series, index) => ({
      series,
      name: names[index],
      count: counts[index],
    }))
    .sort((a, b) => b.count - a.count)
    .forEach(({ series, name }, legendIndex) => {
      series.update({ type: "areaspline", name, legendIndex }, false);
    });
  chart.redraw();
};

const generateData = () => {
  // generate an array of random data
  const data = [];
  const timestamp = Math.floor((Date.now() - 12 * 1000) / 1000) * 1000;
  for (let i = -sampleLimit; i < 0; i += 1) {
    data.push({
      x: timestamp + i * 1000,
      y: 0,
    });
  }

  return data;
};

const Explorer = ({ showChart = true }: { showChart?: boolean }) => {
  const socket = useContext(SocketContext);
  const chartRef = useRef<HighchartsReactRefObject>(null);
  const pendingSamples = useRef<DappActivitySample[]>([]);
  const [seriesFilters, setSeriesFilters] = useState<
    { name: string; color: string; visible: boolean }[]
  >([]);

  const syncSeriesFilters = useCallback(
    (chart: HighchartsReactRefObject["chart"]) => {
      setSeriesFilters(
        chart.series.map((series) => ({
          name: series.name,
          color: typeof series.color === "string" ? series.color : "#26264E",
          visible: series.visible,
        })),
      );
    },
    [],
  );

  const data = generateData();

  const [options] = useState<ChartOptions>({
    chart: {
      type: "areaspline",
      backgroundColor: "#1B1B41",
    },
    title: {
      text: "",
    },
    accessibility: {
      description:
        "Live area spline chart showing recent transactions per dapp on the WAX network.",
    },
    legend: {
      layout: "vertical",
      align: "left",
      verticalAlign: "top",
      enabled: window.innerWidth < 768 ? false : true,
      x: 300,
      y: 0,
      floating: true,
      shadow: true,
      borderWidth: 0,
      borderRadius: 3,
      backgroundColor: "#0A0A27",
      //labelFormat: "{name}&nbsp;&nbsp;180,034",
      title: {
        text: "LATEST TXNS PER DAPP",
        style: {
          color: "#ffffff",
        },
      },
      labelFormatter: function () {
        const record = "data" in this ? this.data[this.data.length - 1] : this;
        return this.name + " " + numberFormat(record ? record.y : 0) + " TXNS";
      },
      padding: 12,
      itemMarginBottom: 3,
      itemMarginTop: 3,
      itemStyle: {
        color: "#ffffff",
        fontWeight: "normal",
        fontSize: "14px",
      },
      itemHoverStyle: {
        color: "#878787",
      },
    },
    xAxis: {
      // categories: [
      //   "12:01",
      //   "12:02",
      //   "12:03",
      //   "12:04",
      //   "12:05",
      //   "12:06",
      //   "12:07",
      //   "12:08",
      //   "12:09",
      //   "12:10",
      //   "12:11",
      // ],
      gridLineWidth: 1,
      minorGridLineWidth: 0,
      gridLineDashStyle: "LongDash",
      gridLineColor: "#37376C",
      lineColor: "transparent",
      type: "datetime",
      labels: {
        overflow: "justify",
        style: { color: "#ffffff", fontSize: "8px" },
      },
    },
    yAxis: {
      title: {
        text: "Transactions",
      },
      gridLineWidth: 0,
      minorGridLineWidth: 0,
      labels: {
        style: { color: "#ffffff", fontSize: "8px" },
      },
    },
    tooltip: {
      shared: true,
      valueSuffix: " transactions",
    },
    credits: {
      enabled: false,
    },
    plotOptions: {
      areaspline: {
        fillOpacity: 0.5,
      },
    },
    series: [
      { name: "Top 1", color: "#FF2CC4", lineWidth: 3, data: [...data] },
      { name: "Top 2", color: "#7C00A8", lineWidth: 3, data: [...data] },
      { name: "Top 3", color: "#0075FF", lineWidth: 3, data: [...data] },
      { name: "Top 4", color: "#0BBD7D", lineWidth: 3, data: [...data] },
      { name: "Top 5", color: "#7798BF", lineWidth: 3, data: [...data] },
    ],
  });

  useEffect(() => {
    if (!socket?.connected) return;

    const onActivity = (sample: DappActivitySample) => {
      const chart = chartRef.current?.chart;
      if (chart) {
        appendSamples(chart, [sample]);
        syncSeriesFilters(chart);
        return;
      }

      const samples = pendingSamples.current;
      samples.push(sample);
      if (samples.length > sampleLimit) samples.shift();
    };
    socket.on("topPerSecondDapps", onActivity);
    return () => {
      socket.off("topPerSecondDapps", onActivity);
    };
  }, [socket, socket?.connected, syncSeriesFilters]);

  const onChartReady = (chart: HighchartsReactRefObject["chart"]) => {
    const samples = pendingSamples.current;
    if (samples.length) {
      appendSamples(chart, samples);
      pendingSamples.current = [];
    }
    syncSeriesFilters(chart);
  };

  const loadingChart = <Skeleton height={400} />;

  return (
    <>
      <div className="cont_sec exp_sec">
        <h2>WAX Explorer</h2>
        <p>Transactions on WAX</p>
        {/* <div className="chart_tabbing">
          <a href="#" className="toggle_tabs">
            Transactions
          </a>
          <ul className="chart_tabs">
            <li className="faded">
              <a className="filtered active" href="#" data-title="transactions">
                Transactions
              </a>
            </li>
            <li>
              <a className="filtered" href="#" data-title="cpu-usage">
                CPU Usage
              </a>
            </li>
          </ul>
        </div>
        <div className="time_list">
          <ul>
            <li className="active">
              <a href="#">1H</a>
            </li>
            <li>
              <a href="#">1D</a>
            </li>
            <li>
              <a href="#">1W</a>
            </li>
            <li>
              <a href="#">1M</a>
            </li>
            <li>
              <a href="#">1Y</a>
            </li>
          </ul>
        </div> */}
        <div className="chart_block transactions" id="transactions">
          <div className="box_inner">
            {showChart ? (
              <ChartBoundary loading={loadingChart}>
                <Chart
                  options={options}
                  ref={chartRef}
                  callback={onChartReady}
                />
              </ChartBoundary>
            ) : (
              loadingChart
            )}
          </div>
          <div className="filters" style={{ justifyContent: "center" }}>
            {seriesFilters.map((series, index) => (
              <a
                href="#"
                className="filter"
                key={index}
                style={{
                  borderColor: series.visible ? series.color : "#26264E",
                }}
                onClick={(e) => {
                  e.preventDefault();
                  const chart = chartRef.current?.chart;
                  if (!chart) return;
                  const chartSeries = chart.series[index];
                  chartSeries.setVisible(!chartSeries.visible);
                  syncSeriesFilters(chart);
                }}
              >
                {/* <span
                    style={{
                      background:
                        "url(/common/images/icon.png) no-repeat center center",
                    }}
                  /> */}
                &nbsp;&nbsp;&nbsp;{series.name}
              </a>
            ))}
          </div>
        </div>
      </div>
    </>
  );
};

export default Explorer;
