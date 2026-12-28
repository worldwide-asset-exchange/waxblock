import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import Skeleton from "react-loading-skeleton";
import { Link, useLocation, useParams } from "react-router";

import { TableHead } from "../../../app/components/table-parts";
import TokenLogo from "../../../app/components/token-logo";
import config from "../../../app/config";
import useTokenLogos from "../../../app/hooks/useTokenLogos";
import { useTranslation, translate } from "../../../app/i18n";
import ApiManager from "../../../app/services/apiManager";
import BlockchainApiManager from "../../../app/services/blockchainApiManager";
import { isSystemToken } from "../../../app/utilities/tokens";
import { getPrecision } from "../../../app/utilities/utility";
import Change from "../change";
import {
  amount,
  marketFor,
  nonnegative,
  percent,
  price,
  tokenStatsQuery,
  unavailable,
  usd,
} from "../market";
import TokenPools from "./components/token-pools";
import TopHolders from "./components/top-holders";

const TokensDetail = () => {
  const { t } = useTranslation();

  const { key } = useParams();
  const { state } = useLocation();
  const [, symbol, network, account] =
    key.match(
      /^([A-Z]{1,7})-([a-z0-9]+)-((?!\.+$)[a-z1-5.]{1,12}[a-j1-5.]?)$/,
    ) ?? [];

  return (
    <>
      <Link
        className="token-back"
        to={{ pathname: "/tokens", search: state?.listSearch }}
      >
        <ArrowLeft size={16} aria-hidden="true" /> {t("tokens.allTokens")}
      </Link>
      {network === config.network ? (
        <TokenDetail
          key={key}
          tokenKey={key}
          symbol={symbol}
          account={account}
        />
      ) : (
        <div className="cont_sec token_sec">
          <h1 className="page-heading">{t("tokens.tokenUnavailable")}</h1>
          <p>
            {network
              ? t("tokens.thisLinkUsesADifferentNetwork")
              : t("tokens.invalidTokenLink")}
          </p>
        </div>
      )}
    </>
  );
};

function TokenDetail({
  tokenKey: key,
  symbol,
  account,
}: {
  tokenKey: string;
  symbol: string;
  account: string;
}) {
  const { t } = useTranslation();

  const getLogoCandidates = useTokenLogos();
  const mainnet = config.network_type === "mainnet";
  const { data: supply, isLoading: isLoadingSupply } = useQuery({
    queryKey: ["token_supply", symbol, account],
    queryFn: async () => {
      const stats = await BlockchainApiManager.getTableRows({
        code: account,
        scope: symbol,
        table: "stat",
        lower_bound: "",
        upper_bound: "",
        index_position: 1,
        key_type: "i64",
        reverse: false,
        json: true,
        show_payer: false,
        limit: -1,
      });
      return stats?.rows?.[0] ?? null;
    },
  });

  const { data: listing, isLoading } = useQuery({
    queryKey: ["tokens_detail", key],
    refetchInterval: 5 * 60_000,
    queryFn: () => ApiManager.getToken(key),
    enabled: mainnet,
  });

  const { data: holdersCount, isLoading: loadingCount } = useQuery({
    queryKey: ["tokens_holdersCount", key],
    queryFn: () => ApiManager.getTokenHoldersCount(key),
  });

  const token =
    mainnet &&
    listing?.symbol === symbol &&
    listing.account === account &&
    (listing.key == null || listing.key === key)
      ? listing
      : undefined;
  const { data: stats, isLoading: loadingStats } = useQuery({
    ...tokenStatsQuery,
    enabled: mainnet && isSystemToken(account, symbol),
  });
  const metrics = tokenMetrics({
    token,
    symbol,
    account,
    stats: mainnet ? stats : undefined,
    isLoading,
    loadingStats,
    supply,
  });

  const { market, waitingForQuote, issued, precision, max } = metrics;

  return (
    <>
      <div className="cont_sec token-overview">
        <TokenHeading
          account={account}
          symbol={symbol}
          getLogoCandidates={getLogoCandidates}
          waitingForQuote={waitingForQuote}
          market={market}
          token={token}
        />
        <TokenStats
          waitingForQuote={waitingForQuote}
          market={market}
          isLoadingSupply={isLoadingSupply}
          issued={issued}
          symbol={symbol}
          precision={precision}
          isLoading={isLoading}
          max={max}
          loadingCount={loadingCount}
          holdersCount={
            nonnegative(holdersCount) ?? nonnegative(token?.holders_count)
          }
        />
        {token && !waitingForQuote && market.warning && (
          <p className="token-note">
            <strong>{t(market.warning)}</strong>
          </p>
        )}
      </div>
      <TokenSections
        getLogoCandidates={getLogoCandidates}
        account={account}
        symbol={symbol}
        metrics={metrics}
        isLoading={isLoading}
        listed={Array.isArray(token?.pairs)}
      />
    </>
  );
}

export default TokensDetail;

function emptyMarketsMessage(symbol: string, listed: boolean) {
  if (config.network_type !== "mainnet")
    return translate("tokens.networkUnavailable", {
      network: config.network_type,
    });
  return listed
    ? translate("tokens.noMarkets", { symbol })
    : translate("tokens.marketDataUnavailable");
}

function TokenSections({
  getLogoCandidates,
  account,
  symbol,
  metrics,
  isLoading,
  listed,
}: {
  account: string;
  symbol: string;
  metrics: ReturnType<typeof tokenMetrics>;
  getLogoCandidates: ReturnType<typeof useTokenLogos>;
  isLoading: boolean;
  listed: boolean;
}) {
  const { t } = useTranslation();

  const { hash, state } = useLocation();
  const { pairs, volumes, totalVolume, market, issued } = metrics;
  const { pools } = market;
  const tabs = [
    { hash: "#pools", label: t("tokens.pools"), count: pools.length },
    { hash: "#markets", label: t("tokens.markets"), count: pairs.length },
    { hash: "#topHolders", label: t("tokens.holders"), count: null },
  ].filter((tab) => tab.count !== 0);
  const current = tabs.find((tab) => tab.hash === hash) ?? tabs[0];
  return (
    <div className="cont_sec tab_sec token_sec token-sections">
      {tabs.length > 1 ? (
        <nav
          className="token-section-links"
          aria-label={t("tokens.tokenDetails")}
        >
          {tabs.map((tab) => (
            <Link
              key={tab.hash}
              to={tab.hash}
              state={state}
              aria-current={tab === current ? "page" : undefined}
            >
              {tab.label}
              {tab.count !== null && (
                <>
                  {" "}
                  <span>{amount(tab.count)}</span>
                </>
              )}
            </Link>
          ))}
        </nav>
      ) : (
        !isLoading && (
          <p className="token-empty-markets">
            {emptyMarketsMessage(symbol, listed)}
          </p>
        )
      )}
      {isLoading ? (
        <Skeleton height={100} />
      ) : current.hash === "#topHolders" ? (
        <div id="topHolders">
          <TopHolders
            symbol={symbol}
            issued={issued}
            precision={metrics.precision}
            priceUsd={market.indicative ? null : market.priceUsd}
          />
        </div>
      ) : current.hash === "#pools" ? (
        <TokenPools pools={pools} getLogoCandidates={getLogoCandidates} />
      ) : (
        <TokenMarkets
          account={account}
          pairs={pairs}
          symbol={symbol}
          volumes={volumes}
          totalVolume={totalVolume}
        />
      )}
    </div>
  );
}

function TokenStats({
  waitingForQuote,
  market,
  isLoadingSupply,
  issued,
  symbol,
  precision,
  isLoading,
  max,
  loadingCount,
  holdersCount,
}) {
  const { t } = useTranslation();

  return (
    <dl className="token-stats">
      <div>
        <dt>{t("common.marketCap")}</dt>
        <dd>
          {waitingForQuote && market.cap === null ? (
            <Skeleton />
          ) : (
            usd(market.cap)
          )}
        </dd>
      </div>
      <SupplyStat
        loading={isLoadingSupply}
        issued={issued}
        symbol={symbol}
        precision={precision}
      />
      <div>
        <dt>{t("tokens.volume24hUsd")}</dt>
        <dd>{isLoading ? <Skeleton /> : usd(market.volume)}</dd>
      </div>
      <div>
        <dt>{t("tokens.maxSupply")}</dt>
        <dd>
          {isLoadingSupply && max === null ? (
            <Skeleton />
          ) : (
            <bdi dir="ltr">{amount(max, symbol)}</bdi>
          )}
        </dd>
      </div>
      <div>
        <dt>
          {market.units === null
            ? t("tokens.poolLiquidity")
            : t("tokens.volume24hTokens")}
        </dt>
        <dd>
          {isLoading ? (
            <Skeleton />
          ) : market.units === null ? (
            usd(market.tvl)
          ) : (
            amount(market.units, symbol)
          )}
        </dd>
      </div>
      <div>
        <dt>{t("tokens.tokenHolders")}</dt>
        <dd>
          {loadingCount ? (
            <Skeleton />
          ) : holdersCount === null ? (
            t("common.unavailable")
          ) : (
            amount(holdersCount)
          )}
        </dd>
      </div>
    </dl>
  );
}

function SupplyStat({ loading, issued, symbol, precision }) {
  const { t } = useTranslation();

  return (
    <div>
      <dt>{t("tokens.issuedSupply")}</dt>
      <dd>
        {loading && issued === null ? (
          <Skeleton />
        ) : (
          <bdi dir="ltr">{amount(issued, symbol)}</bdi>
        )}
        {precision !== null && (
          <small>{t("tokens.precision", { count: precision })}</small>
        )}
      </dd>
    </div>
  );
}

function TokenMarkets({ account, pairs, symbol, volumes, totalVolume }) {
  const { t } = useTranslation();

  return (
    <div className="token-table-wrap" id="markets">
      <table className="token-table token-pairs">
        <TableHead
          columns={[
            "#",
            t("tokens.exchange"),
            t("tokens.pair"),
            t("tokens.volume24h"),
            t("common.price"),
            t("tokens.volumeShare"),
          ]}
        />
        <tbody>
          {pairs.map((pair, index) => {
            const noTrade =
              pair.exchange === "Alcor" && pair.quote?.price === 0;
            return (
              <tr key={`${pair.exchange}:${pair.id ?? pair.pair_quote}`}>
                <td>{amount(index + 1)}</td>
                <td>
                  {pair.exchange === "Alcor" ? (
                    <span className="asset_img">
                      <span>
                        <img src="/exchanges/alcor.png" alt="" />
                      </span>
                      <a
                        href={
                          pair.pair_base && pair.id
                            ? `https://alcor.exchange/v/wax/spot/${encodeURIComponent(pair.id.toLowerCase())}`
                            : pair.pair_quote === "WAX"
                              ? `https://alcor.exchange/v/wax/spot/${symbol.toLowerCase()}-${account}_wax-eosio.token`
                              : "https://alcor.exchange/v/wax/markets"
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {pair.exchange}{" "}
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    </span>
                  ) : (
                    (pair.exchange ?? unavailable)
                  )}
                </td>
                <td data-label={t("tokens.pair")}>
                  {pair.pair_quote
                    ? `${pair.pair_base ?? symbol} / ${pair.pair_quote}`
                    : (pair.id ?? unavailable)}
                  {pair.paused && <small>{t("tokens.paused")}</small>}
                </td>
                <td data-label={t("tokens.volume24h")}>
                  {usd(volumes[index])}
                  {nonnegative(pair.quote?.volume_base_24hr) !== null && (
                    <small>
                      {amount(
                        pair.quote.volume_base_24hr,
                        pair.pair_base ?? symbol,
                      )}
                    </small>
                  )}
                  {nonnegative(pair.quote?.volume_quote_24hr) !== null && (
                    <small>
                      {amount(pair.quote.volume_quote_24hr, pair.pair_quote)}
                    </small>
                  )}
                </td>
                <td data-label={t("common.price")}>
                  {pair.quote?.price_usd === undefined && pair.pair_quote
                    ? price(noTrade ? null : pair.quote?.price, pair.pair_quote)
                    : price(
                        noTrade ||
                          (pair.quote?.price > 0 && pair.quote?.price_usd === 0)
                          ? null
                          : pair.quote?.price_usd,
                      )}
                  {pair.quote?.price_usd !== undefined &&
                    !noTrade &&
                    pair.pair_quote &&
                    nonnegative(pair.quote?.price) !== null && (
                      <small>{price(pair.quote?.price, pair.pair_quote)}</small>
                    )}
                </td>
                <td data-label={t("tokens.volumeShare")}>
                  {totalVolume > 0
                    ? percent((volumes[index] / totalVolume) * 100)
                    : unavailable}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function tokenMetrics({
  token,
  symbol,
  account,
  stats,
  isLoading,
  loadingStats,
  supply,
}) {
  const waitingForQuote = isLoading || loadingStats;
  const chainIssued = chainAmount(supply?.supply, symbol);
  const market = marketFor(
    { ...token, symbol, account },
    stats,
    nonnegative(chainIssued),
  );
  const chainMax = chainAmount(supply?.max_supply, symbol);
  const issued =
    nonnegative(chainIssued) === null ? market.issued : chainIssued;
  const precision =
    chainIssued !== null
      ? getPrecision(chainIssued)
      : nonnegative(token?.supply?.precision);
  const max = nonnegative(chainMax) === null ? market.max : chainMax;
  const pairs = market.pairs;
  const volumes = pairs.map((pair) =>
    nonnegative(pair.quote?.volume_base_24hr_usd),
  );
  const totalVolume = volumes.every((volume) => volume !== null && volume >= 0)
    ? volumes.reduce((sum, volume) => sum + volume, 0)
    : null;
  return {
    market,
    waitingForQuote,
    issued,
    precision,
    max,
    pairs,
    volumes,
    totalVolume,
  };
}

function chainAmount(asset: unknown, symbol: string) {
  if (typeof asset !== "string") return null;
  const match = /^(\d+(?:\.\d{1,18})?) ([A-Z]{1,7})$/.exec(asset);
  return match?.[2] === symbol ? match[1] : null;
}

function TokenHeading({
  account,
  symbol,
  getLogoCandidates,
  waitingForQuote,
  market,
  token,
}) {
  const { t } = useTranslation();

  return (
    <div className="token-heading">
      <TokenLogo
        contract={account ?? ""}
        symbol={symbol ?? ""}
        candidates={getLogoCandidates(account ?? "", symbol ?? "")}
        width={52}
        height={52}
      />
      <div>
        <h1 className="page-heading">{symbol}</h1>
        {token?.metadata?.name && token.metadata.name !== symbol && (
          <div>{token.metadata.name}</div>
        )}
        {account && <Link to={`/account/${account}`}>{account}</Link>}
      </div>
      <div className="token-quote">
        {waitingForQuote && market.priceUsd === null ? (
          <Skeleton width={140} />
        ) : (
          <>
            <strong>
              {market.indicative && "≈"}
              {price(market.priceUsd)}
            </strong>{" "}
            {market.change !== null && (
              <>
                <Change value={market.change} /> <span>{t("tokens.24h")}</span>
              </>
            )}
            {token && !market.system && market.priceWax !== null && (
              <small>{price(market.priceWax, config.token_symbol)}</small>
            )}
          </>
        )}
      </div>
    </div>
  );
}
