import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import Skeleton from "react-loading-skeleton";
import { Link, useParams } from "react-router";

import Icon from "../../../../app/components/ui/Icon";
import ApiManager from "../../../../app/services/apiManager";
import { amount, numeric, percent, usd } from "../../market";
import TopHoldersChart from "./top-holders-chart";

type Props = {
  symbol: string;
  issued: number | null;
  priceUsd: number | null;
};

const TopHolders = ({ symbol, issued, priceUsd }: Props) => {
  const { key } = useParams();
  const { data, isLoading } = useQuery({
    queryKey: ["tokens_topHolders", key],
    queryFn: () => ApiManager.getTokenTopHolders(key),
  });

  const holders = useMemo(() => {
    if (!Array.isArray(data)) return [];
    return data
      .map(([account, balance]) => ({ account, balance: numeric(balance) }))
      .sort((a, b) => (b.balance ?? -1) - (a.balance ?? -1));
  }, [data]);

  if (isLoading) return <Skeleton height={200} />;
  if (!holders.length)
    return (
      <p>
        {Array.isArray(data)
          ? "No holders reported."
          : "Holder data unavailable."}
      </p>
    );

  const total = holders.reduce((sum, holder) => sum + (holder.balance ?? 0), 0);
  const validSupply =
    issued > 0 && total <= issued * (1 + Number.EPSILON * holders.length);
  const complete = holders.every(
    ({ balance }) => balance !== null && balance >= 0,
  );

  return (
    <>
      <h2>
        <span className="icon_box">
          <Icon name="layers" />
        </span>
        Issued supply distribution
      </h2>
      {validSupply && complete ? (
        <TopHoldersChart holders={holders.slice(0, 10)} issued={issued} />
      ) : (
        <p className="token-note">
          Distribution unavailable.{" "}
          {issued > 0
            ? "Holder balances are incomplete or exceed the reported supply."
            : "A positive issued supply is required."}
        </p>
      )}
      <h2>
        Top {holders.length} {symbol} holders
      </h2>
      <div className="token-table-wrap">
        <table className="token-table token-holders">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Account</th>
              <th>{symbol} owned</th>
              <th>Est. value (USD)</th>
              <th>Issued supply (%)</th>
            </tr>
          </thead>
          <tbody>
            {holders.map(({ account, balance }, index) => (
              <tr key={account}>
                <td>{index + 1}</td>
                <td>
                  <Link to={`/account/${account}`}>{account}</Link>
                </td>
                <td data-label={`${symbol} owned`}>{amount(balance)}</td>
                <td data-label="Est. value (USD)">
                  {usd(
                    balance !== null && priceUsd !== null
                      ? balance * priceUsd
                      : null,
                  )}
                </td>
                <td data-label="Issued supply">
                  {percent(
                    validSupply && balance !== null && balance >= 0
                      ? (balance / issued) * 100
                      : null,
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
};

export default TopHolders;
