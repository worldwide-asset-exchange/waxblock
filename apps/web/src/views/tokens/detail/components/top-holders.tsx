import { lazy, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import Icon from "../../../../app/components/ui/Icon";
import ApiManager from "../../../../app/services/apiManager";
import ChartBoundary from "../../../../app/components/chart-boundary";
import Skeleton from "react-loading-skeleton";

const TopHoldersChart = lazy(() => import("./top-holders-chart"));

const TopHolders = ({ token, supply }) => {
  const params = useParams();

  const { data: topHolders } = useQuery({
    queryKey: [`tokens_topHolders`, params.key],
    queryFn: () => ApiManager.getTokenTopHolders(params.key),
  });

  const seriesData = useMemo(() => {
    if (!token || !topHolders || !supply) return [];

    const data = [];
    topHolders?.map((holder, key) => {
      if (key <= 100) {
        const percentage = parseFloat(
          (
            (holder[1] /
              (token?.supply?.circulating || parseFloat(supply?.supply))) *
            100
          ).toLocaleString(undefined, {
            maximumFractionDigits: 2,
          }),
        );
        if (key === 0) {
          data.push({
            name: holder[0],
            y: percentage,
            selected: true,
            sliced: true,
          });
        } else {
          data.push({ name: holder[0], y: percentage });
        }
      }
    });

    return data;
  }, [token, topHolders, supply]);

  return (
    <>
      <div className="top_holders">
        {token && topHolders && supply ? (
          <ChartBoundary loading={<Skeleton height={350} />}>
            <TopHoldersChart holders={seriesData} />
          </ChartBoundary>
        ) : token ? (
          <Skeleton height={350} />
        ) : (
          <p>
            Top holder data is still loading or unavailable. Please check back
            soon.
          </p>
        )}
      </div>
      <h2>
        <span className="icon_box">
          <Icon name="move" />
        </span>
        Top {topHolders ? topHolders.length : null}{" "}
        {token ? token.symbol : null} Holders
      </h2>
      <div className="table_row">
        <div className="table_row_inner">
          <table>
            <tbody>
              <tr>
                <th>Rank</th>
                <th>Account Name</th>
                <th>{token ? token.symbol : null} Owned</th>
                <th>Value</th>
                <th>% of issued supply</th>
              </tr>
              {!topHolders ? (
                <>
                  <tr>
                    <td>
                      <Skeleton />
                    </td>
                    <td>
                      <Skeleton />
                    </td>
                    <td>
                      <Skeleton />
                    </td>
                    <td>
                      <Skeleton />
                    </td>
                    <td>
                      <Skeleton />
                    </td>
                  </tr>
                </>
              ) : null}

              {topHolders &&
                topHolders?.map((holder, index) => (
                  <tr key={index}>
                    <td>{index + 1}</td>
                    <td>
                      <Link to={`/account/${holder[0]}`}>{holder[0]}</Link>
                    </td>
                    <td>
                      {parseFloat(holder[1]).toLocaleString(undefined, {
                        minimumFractionDigits: 4,
                      })}
                    </td>
                    <td>
                      $
                      {(
                        parseFloat(holder[1]) *
                        (token?.marketdata?.price_usd || 0)
                      ).toLocaleString(undefined, {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 0,
                      })}
                    </td>
                    <td>
                      {token?.supply?.circulating || parseFloat(supply?.supply)
                        ? (
                            (holder[1] /
                              (token?.supply?.circulating ||
                                parseFloat(supply?.supply))) *
                            100
                          ).toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                          })
                        : 0}
                      %
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};

export default TopHolders;
