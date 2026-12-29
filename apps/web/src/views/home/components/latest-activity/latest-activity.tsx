import { useQuery } from "@tanstack/react-query";
import { lazy, useState, type ReactNode } from "react";
import Skeleton from "react-loading-skeleton";
import { Link } from "react-router";

import ChartBoundary from "../../../../app/components/chart-boundary";
import config from "../../../../app/config";
import mainnet from "../../../../app/config_mainnet";
import { useTranslation } from "../../../../app/i18n";
import FetchManager from "../../../../app/services/fetchManager";
import {
  numberFormat,
  shortNumberFormat,
} from "../../../../app/utilities/format";
import { isSystemToken } from "../../../../app/utilities/tokens";
import { count, type NetworkActivity } from "../../use-network-activity";
import { ChartSkeleton, priceChartHeight } from "../chart-skeleton";

const PriceChart = lazy(() => import("../price-chart"));

function isWaxMainnet() {
  return (
    config.network_type === "mainnet" &&
    config.network === "wax" &&
    config.chain_id === mainnet.chain_id &&
    isSystemToken("eosio.token", "WAX")
  );
}

const LatestActivity = ({
  activity,
  paused = false,
  onTogglePause,
  children,
}: {
  activity: NetworkActivity;
  paused?: boolean;
  onTogglePause?: () => void;
  children?: ReactNode;
}) => {
  const { t } = useTranslation();

  const { connection, head, statistics, tps } = activity;
  const local = connection === "Local";
  const pending = connection !== "Disconnected";
  const waiting = pending && head === undefined;
  const missing = waiting ? <Skeleton /> : "—";
  const noStats = pending && statistics === undefined ? <Skeleton /> : "—";
  const blocks = [
    [t("home.headBlock"), count(head?.head_block_num)],
    [t("home.lastIrreversible"), count(head?.last_irreversible_block_num)],
  ] as const;
  const producer = head?.head_block_producer;
  const waxMarket = isWaxMainnet();
  const market = waxMarket ? statistics?.market_data : undefined;
  const { providerAccounts, needsAccounts, fallback, accounts } =
    useAccountCount({ statistics, connection, paused });
  const added = count(statistics?.total_accounts_change);
  const assets = count(statistics?.atomicassets?.assets_count);
  const transfers = count(statistics?.atomicassets?.transfers_24h);

  return (
    <section className="cont_sec home-network" aria-labelledby="network-title">
      <div className="home-heading">
        <h1 id="network-title">{t("home.latestActivity")}</h1>
        {!paused && <ActivityStatus activity={activity} />}
        {onTogglePause && (
          <button type="button" className="feed-pause" onClick={onTogglePause}>
            {paused ? t("home.resumeUpdates") : t("home.pauseUpdates")}
          </button>
        )}
      </div>
      <ChainStats
        blocks={blocks}
        missing={missing}
        producer={producer}
        local={local}
        tps={tps}
        pending={pending}
      />
      {!local && (
        <AccountStats
          marketCap={Number(market?.market_cap?.usd)}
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
      {children}
      {waxMarket && (
        <ChartBoundary
          loading={
            <div className="home-price">
              <div className="price-history price-history-loading">
                <ChartSkeleton height={priceChartHeight} />
              </div>
              <div className="price-converter" />
            </div>
          }
        >
          <PriceChart
            paused={paused}
            ath={market?.ath?.usd}
            atl={market?.atl?.usd}
            spot={market?.current_price?.usd}
            change24h={market?.price_change_percentage_24h}
          />
        </ChartBoundary>
      )}
    </section>
  );
};

export default LatestActivity;

function ActivityStatus({ activity }: { activity: NetworkActivity }) {
  const { t } = useTranslation();
  const { connection, head, contracts, statistics } = activity;
  let status =
    connection === "Connecting" ? t("home.connecting") : t("home.disconnected");
  let delayed = connection === "Disconnected";
  if (head === null) {
    status = t("home.blockDelayed");
    delayed = true;
  } else if (connection === "Local") status = t("home.localRefresh");
  // Older providers omit zero TPS samples even while the feed is healthy.
  else if (contracts === null || statistics === null) {
    status = t("home.activityDelayed");
    delayed = true;
  } else if (connection === "Connected") {
    if (head) return null;
    status = t("home.waitingForBlocks");
  }
  return (
    <span role="status" data-delayed={delayed}>
      {status}
    </span>
  );
}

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
  const { t } = useTranslation();

  return (
    <dl className="home-totals">
      <div>
        <dt>{t("common.marketCap")}</dt>
        <dd>
          {marketCap > 0 && Number.isFinite(marketCap)
            ? `$${shortNumberFormat(marketCap)}`
            : noStats}
        </dd>
      </div>
      <div>
        <dt>{t("common.accounts")}</dt>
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
        <dt>{t("home.nftsCreated")}</dt>
        <dd>{assets ? numberFormat(assets) : noStats}</dd>
      </div>
      <div>
        <dt>{t("home.nftTransfers24h")}</dt>
        <dd>{transfers !== null ? numberFormat(transfers) : noStats}</dd>
      </div>
    </dl>
  );
}

function ChainStats({ blocks, missing, producer, local, tps, pending }) {
  const { t } = useTranslation();

  // Keep a keyboard user's destination stable while new blocks arrive.
  const [focused, setFocused] = useState<{
    blocks: typeof blocks;
    producer: typeof producer;
  } | null>(null);
  const currentProducer = focused ? focused.producer : producer;
  return (
    <dl
      className="home-metrics"
      onFocus={() => setFocused({ blocks, producer })}
      onBlur={() => setFocused(null)}
    >
      {(focused?.blocks ?? blocks).map(([label, block]) => (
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
        <dt>{t("home.currentProducer")}</dt>
        <dd>
          {currentProducer ? (
            <Link to={`/account/${currentProducer}`}>{currentProducer}</Link>
          ) : (
            missing
          )}
        </dd>
      </div>
      {!local && (
        <div>
          <dt>{t("home.transactionsSec")}</dt>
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
      )}
    </dl>
  );
}

function useAccountCount({ statistics, connection, paused }) {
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
    refetchInterval: paused ? false : 5 * 60_000,
    refetchOnReconnect: !paused,
    retry: 1,
  });
  const accounts = providerAccounts || (needsAccounts && fallback.data);
  return { providerAccounts, needsAccounts, fallback, accounts };
}
