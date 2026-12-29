import Skeleton from "react-loading-skeleton";

export const activityChartHeight = 270;
export const priceChartHeight = 214;

export function ChartSkeleton({ height }: { height: number }) {
  return (
    <Skeleton inline containerClassName="home-chart-skeleton" height={height} />
  );
}
