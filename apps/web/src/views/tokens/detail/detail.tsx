import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import Skeleton from "react-loading-skeleton";
import { Link, useLocation, useParams } from "react-router";

import { TableHead } from "../../../app/components/table-parts";
import TokenLogo from "../../../app/components/token-logo";
import config from "../../../app/config";
import useTokenLogos from "../../../app/hooks/useTokenLogos";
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
import TopHolders from "./components/top-holders";

const TokensDetail = () => {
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
        <ArrowLeft size={16} aria-hidden="true" /> All tokens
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
          <h2>Token unavailable</h2>
          <p>
            {network
              ? "This link uses a different network."
              : "Invalid token link."}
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
    queryFn: () => ApiManager.getToken(key),
    enabled: mainnet,
  });

  const { data: holdersCount, isLoading: loadingCount } = useQuery({
    queryKey: ["tokens_holdersCount", key],
    queryFn: () => ApiManager.getTokenHoldersCount(key),
  });

  const token = mainnet ? listing : undefined;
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
          holdersCount={nonnegative(holdersCount)}
        />
        {token && !waitingForQuote && market.excluded && (
          <p className="token-note">
            <strong>{market.excluded}</strong>
          </p>
        )}
      </div>
      <TokenSections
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

function TokenSections({
  account,
  symbol,
  metrics,
  isLoading,
  listed,
}: {
  account: string;
  symbol: string;
  metrics: ReturnType<typeof tokenMetrics>;
  isLoading: boolean;
  listed: boolean;
}) {
  const { hash, state } = useLocation();
  const { pairs, volumes, totalVolume, market, issued } = metrics;
  const hasMarkets = pairs.length > 0;
  const showHolders = hash === "#topHolders" || (!isLoading && !hasMarkets);
  return (
    <div className="cont_sec tab_sec token_sec token-sections">
      {hasMarkets && (
        <nav className="token-section-links" aria-label="Token details">
          <Link
            to="#markets"
            state={state}
            aria-current={!showHolders ? "page" : undefined}
          >
            Markets <span>{pairs.length}</span>
          </Link>
          <Link
            to="#topHolders"
            state={state}
            aria-current={showHolders ? "page" : undefined}
          >
            Holders
          </Link>
        </nav>
      )}
      {!hasMarkets && !isLoading && (
        <p className="token-empty-markets">
          {config.network_type !== "mainnet"
            ? `Market data is unavailable on ${config.network_type}.`
            : !listed
              ? "Market data unavailable."
              : `No markets listed for ${symbol}.`}
        </p>
      )}
      {showHolders ? (
        <div id="topHolders">
          <TopHolders
            symbol={symbol}
            issued={nonnegative(issued)}
            priceUsd={market.priceUsd}
          />
        </div>
      ) : isLoading ? (
        <Skeleton height={100} />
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
  return (
    <dl className="token-stats">
      <div>
        <dt>Market cap</dt>
        <dd>
          {waitingForQuote && market.cap === null ? (
            <Skeleton />
          ) : (
            usd(market.cap)
          )}
        </dd>
      </div>
      <div>
        <dt>Issued supply</dt>
        <dd>
          {isLoadingSupply && issued === null ? (
            <Skeleton />
          ) : (
            amount(issued, symbol)
          )}
          {precision !== null && (
            <small>
              {precision} decimal {precision === 1 ? "place" : "places"}
            </small>
          )}
        </dd>
      </div>
      <div>
        <dt>Volume (24h USD)</dt>
        <dd>{isLoading ? <Skeleton /> : usd(market.volume)}</dd>
      </div>
      <div>
        <dt>Max supply</dt>
        <dd>
          {isLoadingSupply && max === null ? <Skeleton /> : amount(max, symbol)}
        </dd>
      </div>
      <div>
        <dt>Volume (24h tokens)</dt>
        <dd>{isLoading ? <Skeleton /> : amount(market.units, symbol)}</dd>
      </div>
      <div>
        <dt>Token holders</dt>
        <dd>
          {loadingCount ? (
            <Skeleton />
          ) : holdersCount === null ? (
            "Unavailable"
          ) : (
            amount(holdersCount)
          )}
        </dd>
      </div>
    </dl>
  );
}

function TokenMarkets({ account, pairs, symbol, volumes, totalVolume }) {
  return (
    <div className="token-table-wrap" id="markets">
      <table className="token-table token-pairs">
        <TableHead
          columns={[
            "#",
            "Exchange",
            "Pair",
            "Volume (24h)",
            "Price",
            "Volume share",
          ]}
        />
        <tbody>
          {pairs.map((pair, index) => {
            const noTrade =
              pair.exchange === "Alcor" && pair.quote?.price === 0;
            return (
              <tr key={`${pair.exchange}:${pair.id ?? pair.pair_quote}`}>
                <td>{index + 1}</td>
                <td>
                  {pair.exchange === "Alcor" ? (
                    <span className="asset_img">
                      <span>
                        <img src="/exchanges/alcor.png" alt="" />
                      </span>
                      <a
                        href={
                          pair.pair_quote === "WAX"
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
                <td data-label="Pair">
                  {pair.pair_quote
                    ? `${symbol} / ${pair.pair_quote}`
                    : (pair.id ?? unavailable)}
                </td>
                <td data-label="Volume (24h)">
                  {usd(volumes[index])}
                  <small>{amount(pair.quote?.volume_base_24hr, symbol)}</small>
                  <small>
                    {amount(pair.quote?.volume_quote_24hr, pair.pair_quote)}
                  </small>
                </td>
                <td data-label="Price">
                  {price(
                    noTrade ||
                      (pair.quote?.price > 0 && pair.quote?.price_usd === 0)
                      ? null
                      : pair.quote?.price_usd,
                  )}
                  {!noTrade &&
                    pair.pair_quote &&
                    nonnegative(pair.quote?.price) !== null && (
                      <small>{price(pair.quote?.price, pair.pair_quote)}</small>
                    )}
                </td>
                <td data-label="Volume share">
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
  const market = marketFor({ ...token, symbol, account }, stats);
  const waitingForQuote = isLoading || loadingStats;
  const chainIssued = supply?.supply?.split(" ")[0];
  const chainMax = supply?.max_supply?.split(" ")[0];
  const issued =
    nonnegative(chainIssued) === null ? market.issued : chainIssued;
  const precision = supply?.supply
    ? getPrecision(supply.supply)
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

function TokenHeading({
  account,
  symbol,
  getLogoCandidates,
  waitingForQuote,
  market,
  token,
}) {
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
        <h2>{symbol}</h2>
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
            <strong>{price(market.priceUsd)}</strong>{" "}
            {market.change !== null && (
              <>
                <Change value={market.change} /> <span>24h</span>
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
