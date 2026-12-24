import { useQuery } from "@tanstack/react-query";
import Skeleton from "react-loading-skeleton";
import { Link, useParams } from "react-router";

import { TableHead } from "../../../app/components/table-parts";
import TokenLogo from "../../../app/components/token-logo";
import Icon from "../../../app/components/ui/Icon";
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
  numeric,
  percent,
  price,
  tokenStatsQuery,
  unavailable,
  usd,
} from "../market";
import TopHolders from "./components/top-holders";

const TokensDetail = () => {
  const getLogoCandidates = useTokenLogos();
  const { key } = useParams();
  const [, localSymbol, localAccount] =
    key.match(/^([A-Za-z0-9]+)-[a-z]+-([a-z0-9.]+)$/) ?? [];

  const { data: supply, isLoading: isLoadingSupply } = useQuery({
    queryKey: ["token_supply", localSymbol, localAccount],
    queryFn: async () => {
      const stats = await BlockchainApiManager.getTableRows({
        code: localAccount,
        scope: localSymbol,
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
    enabled: !!localAccount,
  });

  const { data: token, isLoading } = useQuery({
    queryKey: ["tokens_detail", key],
    queryFn: () => ApiManager.getToken(key),
  });

  const { data: holdersCount, isLoading: loadingCount } = useQuery({
    queryKey: ["tokens_holdersCount", key],
    queryFn: () => ApiManager.getTokenHoldersCount(key),
  });

  const symbol = token?.symbol ?? localSymbol;
  const account = token?.account ?? localAccount;
  const { data: stats, isLoading: loadingStats } = useQuery({
    ...tokenStatsQuery,
    enabled: isSystemToken(account, symbol),
  });
  const {
    market,
    waitingForQuote,
    issued,
    precision,
    max,
    pairs,
    volumes,
    totalVolume,
  } = tokenMetrics({
    token,
    symbol,
    account,
    stats,
    isLoading,
    loadingStats,
    supply,
  });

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
          holdersCount={holdersCount}
        />
        {token && market.excluded && (
          <p className="token-note">
            <strong>{market.excluded}.</strong> Excluded from the combined
            estimate. Prices and holder values may be unreliable.
          </p>
        )}
      </div>
      <TokenMarkets
        isLoading={isLoading}
        token={token}
        pairs={pairs}
        symbol={symbol}
        volumes={volumes}
        totalVolume={totalVolume}
      />
      <div className="cont_sec tab_sec token_sec" id="topHolders">
        <TopHolders
          symbol={symbol}
          issued={issued}
          priceUsd={market.priceUsd}
        />
      </div>
    </>
  );
};

export default TokensDetail;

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
        <dd>{loadingCount ? <Skeleton /> : amount(holdersCount)}</dd>
      </div>
    </dl>
  );
}

function TokenMarkets({
  isLoading,
  token,
  pairs,
  symbol,
  volumes,
  totalVolume,
}) {
  return (
    <div className="cont_sec tab_sec token_sec">
      <h2>
        <span className="icon_box">
          <Icon name="trending" />
        </span>
        Markets
      </h2>
      {isLoading ? (
        <Skeleton />
      ) : !token?.pairs ? (
        <p>Market data unavailable.</p>
      ) : !pairs.length ? (
        <p>No markets for {symbol} listed on WAX Block.</p>
      ) : (
        <div className="token-table-wrap">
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
              {pairs.map((pair, index) => (
                <tr key={`${pair.exchange}:${pair.id ?? pair.pair_quote}`}>
                  <td>{index + 1}</td>
                  <td>
                    {pair.exchange === "Alcor" ? (
                      <span className="asset_img">
                        <span>
                          <img src="/exchanges/alcor.png" alt="" />
                        </span>
                        <a
                          href="https://www.alcor.exchange/markets"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {pair.exchange}
                        </a>
                      </span>
                    ) : (
                      (pair.exchange ?? unavailable)
                    )}
                  </td>
                  <td data-label="Pair">{pair.id ?? unavailable}</td>
                  <td data-label="Volume (24h)">
                    {usd(volumes[index])}
                    <small>
                      {amount(pair.quote?.volume_base_24hr, symbol)}
                    </small>
                    <small>
                      {amount(pair.quote?.volume_quote_24hr, pair.pair_quote)}
                    </small>
                  </td>
                  <td data-label="Price">
                    {price(pair.quote?.price_usd)}
                    {pair.pair_quote && (
                      <small>{price(pair.quote?.price, pair.pair_quote)}</small>
                    )}
                  </td>
                  <td data-label="Volume share">
                    {totalVolume > 0
                      ? percent((volumes[index] / totalVolume) * 100)
                      : unavailable}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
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
  const issued =
    numeric(supply?.supply?.split(" ")[0]) ??
    numeric(token?.supply?.circulating);
  const precision = supply?.supply
    ? getPrecision(supply.supply)
    : numeric(token?.supply?.precision);
  const max =
    numeric(supply?.max_supply?.split(" ")[0]) ?? numeric(token?.supply?.max);
  const pairs = token?.pairs ?? [];
  const volumes = pairs.map((pair) =>
    numeric(pair.quote?.volume_base_24hr_usd),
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
        <h2>{symbol ?? unavailable}</h2>
        {account && <Link to={`/account/${account}`}>{account}</Link>}
      </div>
      <div className="token-quote">
        {waitingForQuote && market.priceUsd === null ? (
          <Skeleton width={140} />
        ) : (
          <>
            <strong>{price(market.priceUsd)}</strong>{" "}
            <Change value={market.change} /> <span>24h</span>
            {token && !market.system && market.priceWax !== null && (
              <small>{price(market.priceWax, config.token_symbol)}</small>
            )}
          </>
        )}
      </div>
    </div>
  );
}
