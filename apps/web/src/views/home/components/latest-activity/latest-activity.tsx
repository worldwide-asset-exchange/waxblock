import { useQuery } from "@tanstack/react-query";
import Skeleton from "react-loading-skeleton";
import { Link } from "react-router";

import config from "../../../../app/config";
import FetchManager from "../../../../app/services/fetchManager";
import {
  currencyFormat,
  numberFormat,
  shortNumberFormat,
} from "../../../../app/utilities/format";
import { count, type NetworkActivity } from "../../use-network-activity";

const LatestActivity = ({ activity }: { activity: NetworkActivity }) => {
  const { connection, head, statistics, tps } = activity;
  const local = connection === "Local";
  const pending = connection !== "Disconnected";
  const waiting = pending && head === undefined;
  const missing = waiting ? <Skeleton /> : "—";
  const noStats = pending && statistics === undefined ? <Skeleton /> : "—";
  const blocks = [
    ["Head block", count(head?.head_block_num)],
    ["Last irreversible", count(head?.last_irreversible_block_num)],
  ] as const;
  const producer = head?.head_block_producer;
  const market = statistics?.market_data;
  const price = Number(market?.current_price?.usd);
  const marketCap = Number(market?.market_cap?.usd);
  const change = market?.price_change_percentage_24h;
  const { providerAccounts, needsAccounts, fallback, accounts } =
    useAccountCount({ statistics, connection });
  const added = count(statistics?.total_accounts_change);
  const assets = count(statistics?.atomicassets?.assets_count);
  const transfers = count(statistics?.atomicassets?.transfers_24h);
  let status: string | null = connection;
  if (head === null) status = "Block updates delayed";
  else if (local) status = "Local · 30s refresh";
  // Older providers omit zero TPS samples even while the feed is healthy.
  else if (activity.contracts === null || statistics === null)
    status = "Activity updates delayed";
  else if (connection === "Connected")
    status = head ? null : "Waiting for blocks";

  return (
    <>
      <div className="home-heading">
        <h1 id="network-title">Latest Activity</h1>
        {status && (
          <span role="status" data-status={status}>
            {status}
          </span>
        )}
      </div>
      <ChainStats
        blocks={blocks}
        missing={missing}
        producer={producer}
        local={local}
        tps={tps}
        pending={pending}
        price={price}
        noStats={noStats}
        change={change}
      />
      {!local && (
        <AccountStats
          marketCap={marketCap}
          noStats={noStats}
          accounts={accounts}
          needsAccounts={needsAccounts}
          fallback={fallback}
          providerAccounts={providerAccounts}
          added={added}
          assets={assets}
          transfers={transfers}
        />
      )}
    </>
  );
};

export default LatestActivity;

function AccountStats({
  marketCap,
  noStats,
  accounts,
  needsAccounts,
  fallback,
  providerAccounts,
  added,
  assets,
  transfers,
}) {
  return (
    <dl className="home-totals">
      <div>
        <dt>Market cap</dt>
        <dd>
          {marketCap > 0 && Number.isFinite(marketCap)
            ? `$${shortNumberFormat(marketCap)}`
            : noStats}
        </dd>
      </div>
      <div>
        <dt>Accounts</dt>
        <dd>
          {accounts ? (
            numberFormat(accounts)
          ) : needsAccounts && fallback.isLoading ? (
            <Skeleton />
          ) : (
            noStats
          )}
          {providerAccounts > 0 && added > 0 && (
            <small data-trend="up">+{numberFormat(added)} (24h)</small>
          )}
        </dd>
      </div>
      <div>
        <dt>NFTs created</dt>
        <dd>{assets ? numberFormat(assets) : noStats}</dd>
      </div>
      <div>
        <dt>NFT transfers (24h)</dt>
        <dd>{transfers !== null ? numberFormat(transfers) : noStats}</dd>
      </div>
    </dl>
  );
}

function ChainStats({
  blocks,
  missing,
  producer,
  local,
  tps,
  pending,
  price,
  noStats,
  change,
}) {
  return (
    <dl className="home-metrics">
      {blocks.map(([label, block]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            {block !== null ? (
              <Link to={`/block/${block}`}>{numberFormat(block)}</Link>
            ) : (
              missing
            )}
          </dd>
        </div>
      ))}
      <div>
        <dt>Current Producer</dt>
        <dd>
          {producer ? (
            <Link to={`/account/${producer}`}>{producer}</Link>
          ) : (
            missing
          )}
        </dd>
      </div>
      {!local && (
        <>
          <div>
            <dt>Transactions / sec</dt>
            <dd>
              {tps ? (
                numberFormat(tps.value)
              ) : pending && tps === undefined ? (
                <Skeleton />
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt>WAX price</dt>
            <dd>
              {price > 0 && Number.isFinite(price)
                ? `$${currencyFormat(price, 3)}`
                : noStats}
              {price > 0 && Number.isFinite(change) && (
                <small data-trend={change < 0 ? "down" : "up"}>
                  {change > 0 ? "+" : ""}
                  {currencyFormat(change)}% (24h)
                </small>
              )}
            </dd>
          </div>
        </>
      )}
    </dl>
  );
}

function useAccountCount({ statistics, connection }) {
  const providerAccounts = count(statistics?.total_accounts);
  const needsAccounts =
    connection === "Connected" && statistics !== undefined && !providerAccounts;
  const fallback = useQuery({
    queryKey: ["usercount", config.network],
    enabled: needsAccounts,
    queryFn: async ({ signal }) => {
      const total = await FetchManager.get(config.endpoints.lightapi, {
        path: `/api/usercount/${config.network}`,
        signal,
      });
      return count(total);
    },
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    retry: 1,
  });
  const accounts = providerAccounts || (needsAccounts && fallback.data);
  return { providerAccounts, needsAccounts, fallback, accounts };
}
