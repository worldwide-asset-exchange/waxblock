import {
  Chart,
  Highcharts,
  type ChartOptions,
} from "../../../../app/utilities/highcharts";
import "highcharts/es-modules/masters/highcharts-3d.src.js";

type HolderPoint = {
  name: string;
  y: number;
  selected?: boolean;
  sliced?: boolean;
};

const TopHoldersChart = ({ holders }: { holders: HolderPoint[] }) => {
  const options: ChartOptions = {
    chart: {
      type: "pie",
      options3d: {
        enabled: true,
        alpha: 45,
      },
      styledMode: false,
      height: 350,
      backgroundColor: "transparent",
    },
    title: {
      text: "",
    },
    accessibility: {
      description:
        "Three-dimensional pie chart showing the distribution of token holdings among the top holders.",
    },
    subtitle: {
      text: "",
    },
    exporting: { enabled: false },
    credits: {
      enabled: false,
    },
    tooltip: {
      hideDelay: 3000,
      useHTML: true,
      followPointer: false,
      style: {
        padding: "0",
        pointerEvents: "auto",
      },
      formatter: function () {
        let ret =
          '<a href="/account/' +
          this.name +
          '" style="color:inherit"><b>' +
          this.name +
          "</b></a><br>";
        ret +=
          '<span style="color:' +
          this.color +
          '">\u25CF</span> ' +
          this.series.name +
          ": ";
        ret += "<b>" + Highcharts.numberFormat(this.y, 2) + "</b>";
        return ret;
      },
    },
    plotOptions: {
      pie: {
        innerSize: 110,
        depth: 50,
        allowPointSelect: true,
        cursor: "pointer",
        size: "100%",
        dataLabels: {
          enabled: true,
          format: "<b>{point.name}</b>: {point.y:,.2f} %",
          style: {
            color:
              (Highcharts.theme as { contrastTextColor?: string } | undefined)
                ?.contrastTextColor ?? "black",
          },
        },
      },
    },
    series: [
      {
        colorByPoint: true,
        name: "Tokens",
        data: holders,
      },
    ],
  };

  return <Chart options={options} />;
};

export default TopHoldersChart;
