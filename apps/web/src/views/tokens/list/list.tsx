import { useMemo, useState } from "react";
import Skeleton from "react-loading-skeleton";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import TokenLogo from "../../../app/components/token-logo";
import useTokenLogos from "../../../app/hooks/useTokenLogos";
import ApiManager from "../../../app/services/apiManager";
import Pagination from "../../../app/components/ui/Pagination";
import Icon from "../../../app/components/ui/Icon";
import Change from "../change";
import { amount, marketFor, price, summarizeMarkets, usd } from "../market";

const itemsPerPage = 100;

const TokensList = () => {
  const getLogoCandidates = useTokenLogos();
  const { data: stats, isLoading: loadingStats } = useQuery({
    queryKey: ["tokens_stats"],
    queryFn: () => ApiManager.getTokensStats(),
  });
  const { data: tokens, isLoading } = useQuery({
    queryKey: ["tokens"],
    queryFn: () => ApiManager.getTokens(),
  });
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);

  const { rows, summary } = useMemo(() => {
    const rows = (tokens ?? []).map((token) => ({
      token,
      market: marketFor(token, stats),
    }));
    return {
      rows,
      summary: summarizeMarkets(
        rows.map(({ market }) => market),
        stats,
      ),
    };
  }, [tokens, stats]);

  const filteredTokens = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows
      .filter(({ token }) =>
        [token.symbol, token.account, token.metadata?.name]
          .join(" ")
          .toLowerCase()
          .includes(query),
      )
      .sort(
        (a, b) =>
          Number(b.market.system) - Number(a.market.system) ||
          Number(!!a.market.excluded) - Number(!!b.market.excluded),
      );
  }, [rows, search]);

  const pageCount = Math.ceil(filteredTokens.length / itemsPerPage);
  const effectivePage = Math.min(page, Math.max(pageCount - 1, 0));
  const offset = effectivePage * itemsPerPage;
  const currentItems = filteredTokens.slice(offset, offset + itemsPerPage);
  const waitingForWax = loadingStats || isLoading;

  return (
    <>
      <div className="cont_sec token-summary">
        <dl>
          <div>
            <dt>WAX price</dt>
            <dd>
              {waitingForWax && summary.waxPrice === null ? (
                <Skeleton />
              ) : (
                price(summary.waxPrice)
              )}
            </dd>
          </div>
          <div>
            <dt>WAX market cap</dt>
            <dd>
              {waitingForWax && summary.waxCap === null ? (
                <Skeleton />
              ) : (
                usd(summary.waxCap)
              )}
            </dd>
          </div>
          <div>
            <dt>Other tokens (est.)</dt>
            <dd>{isLoading ? <Skeleton /> : usd(summary.subtotal)}</dd>
          </div>
          <div>
            <dt>Combined cap (est.)</dt>
            <dd>
              {waitingForWax && summary.combined === null ? (
                <Skeleton />
              ) : (
                usd(summary.combined)
              )}
            </dd>
          </div>
        </dl>
      </div>
      <div className="cont_sec tab_sec token_sec">
        <h2>
          <span className="icon_box">
            <Icon name="handCoins" />
          </span>
          WAX Tokens
        </h2>
        <div className="token_search">
          <input
            type="search"
            placeholder="Search token symbol, name or contract..."
            aria-label="Search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
          />
        </div>
        <div className="token-table-wrap">
          <table className="token-table token-list">
            <thead>
              <tr>
                <th>#</th>
                <th>Name</th>
                <th>Market cap</th>
                <th>Price (USD)</th>
                <th>Change (24h)</th>
                <th>Volume (24h)</th>
                <th>Issued supply</th>
                <th>Contract</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={8}>
                    <Skeleton count={5} height={32} />
                  </td>
                </tr>
              )}
              {!isLoading && !currentItems.length && (
                <tr>
                  <td colSpan={8}>
                    {!tokens
                      ? "Token data unavailable."
                      : search
                        ? "No tokens match your search."
                        : "No tokens listed."}
                  </td>
                </tr>
              )}
              {currentItems.map(({ token, market }, index) => (
                <tr key={token.key}>
                  <td>{offset + index + 1}</td>
                  <td>
                    <span className="asset_img">
                      <span>
                        <TokenLogo
                          contract={token.account}
                          symbol={token.symbol}
                          candidates={getLogoCandidates(
                            token.account,
                            token.symbol,
                          )}
                          width={30}
                          height={30}
                        />
                      </span>
                      <Link to={`/tokens/${token.key}`}>
                        {!token.metadata?.name ||
                        token.metadata.name === token.symbol
                          ? token.symbol
                          : `${token.metadata.name} (${token.symbol})`}
                      </Link>
                    </span>
                  </td>
                  <td data-label="Market cap">
                    {usd(market.cap, true)}
                    {market.excluded && (
                      <small className="token-warning">{market.excluded}</small>
                    )}
                  </td>
                  <td data-label="Price (USD)">{price(market.priceUsd)}</td>
                  <td data-label="Change (24h)">
                    <Change value={market.change} />
                  </td>
                  <td data-label="Volume (24h)">{usd(market.volume, true)}</td>
                  <td data-label="Issued supply">
                    {amount(token.supply?.circulating, token.symbol)}
                  </td>
                  <td data-label="Contract">
                    <Link to={`/account/${token.account}`}>
                      {token.account}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {pageCount > 1 && (
        <Pagination
          onPageChange={setPage}
          pageRangeDisplayed={5}
          pageCount={pageCount}
          page={effectivePage}
        />
      )}
    </>
  );
};

export default TokensList;
