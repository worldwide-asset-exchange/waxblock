import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { startTransition, useMemo, useOptimistic, useRef } from "react";
import Skeleton from "react-loading-skeleton";
import { Link, useSearchParams } from "react-router";

import TokenLogo from "../../../app/components/token-logo";
import Pagination from "../../../app/components/ui/Pagination";
import config from "../../../app/config";
import useTokenLogos from "../../../app/hooks/useTokenLogos";
import ApiManager from "../../../app/services/apiManager";
import Change from "../change";
import {
  amount,
  marketFor,
  type MarketToken,
  price,
  summarizeMarkets,
  tokenStatsQuery,
  usd,
} from "../market";

const itemsPerPage = 100;

type Listing = MarketToken & {
  key: string;
  metadata?: { name?: string };
};

const sorts = {
  rank: "Rank",
  symbol: "Token",
  cap: "Market cap",
  priceUsd: "Price (USD)",
  change: "24h change",
  volume: "24h volume",
  issued: "Issued supply",
  account: "Contract",
};
const filters = {
  all: "All tokens",
  priced: "Priced",
  unpriced: "Unpriced",
  included: "Included",
  excluded: "Excluded",
};

type Sort = keyof typeof sorts;
const columns = Object.keys(sorts) as Sort[];

function TokensList() {
  if (config.network_type !== "mainnet") {
    return (
      <div className="cont_sec token_sec">
        <h2>WAX Tokens</h2>
        <p>Token listings unavailable on {config.network_type}.</p>
      </div>
    );
  }
  return <MainnetTokens />;
}

function MainnetTokens() {
  const getLogoCandidates = useTokenLogos();
  const { data: stats, isLoading: loadingStats } = useQuery(tokenStatsQuery);
  const { data: tokens, isLoading } = useQuery({
    queryKey: ["tokens"],
    refetchInterval: 5 * 60_000,
    queryFn: () => ApiManager.getTokens() as Promise<Listing[]>,
  });
  const [urlParams, setParams] = useSearchParams();
  // Keep rapid edits together while the router commits the URL change.
  const [params, setPendingParams] = useOptimistic(urlParams);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const search = params.get("q") ?? "";
  const sort = columns.find((key) => key === params.get("sort")) ?? "rank";
  const filter =
    Object.keys(filters).find((key) => key === params.get("filter")) ?? "all";
  const ascending = params.get("order") === "asc";
  const requestedPage = Number(params.get("page"));
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage - 1
      : 0;

  function update(changes: Record<string, string>) {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    startTransition(() => {
      setPendingParams(next);
      setParams(next, { replace: true });
    });
  }

  function sortBy(field: Sort) {
    const asc =
      field === sort ? !ascending : field === "symbol" || field === "account";
    update({
      sort: field === "rank" ? "" : field,
      order: field !== "rank" && asc ? "asc" : "",
    });
  }

  const { rows, summary } = useMemo(() => {
    const rows = (Array.isArray(tokens) ? tokens : []).map((token) => ({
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
      .filter(({ token, market }) => {
        if (filter === "priced" && market.priceUsd === null) return false;
        if (filter === "unpriced" && market.priceUsd !== null) return false;
        if (filter === "included" && market.excluded) return false;
        if (filter === "excluded" && !market.excluded) return false;
        return [token.symbol, token.account, token.metadata?.name].some(
          (value) => value?.toLowerCase().includes(query),
        );
      })
      .sort((a, b) => {
        if (sort === "rank") {
          // Thin markets can have high reported caps even with no trades.
          return (
            Number(b.market.system) - Number(a.market.system) ||
            Number(a.market.flagged) - Number(b.market.flagged) ||
            Number(a.market.excluded) - Number(b.market.excluded) ||
            (a.market.excluded
              ? (b.market.volume ?? -1) - (a.market.volume ?? -1)
              : 0) ||
            (b.market.cap ?? -1) - (a.market.cap ?? -1)
          );
        }
        const direction = ascending ? 1 : -1;
        if (sort === "symbol" || sort === "account")
          return direction * a.token[sort].localeCompare(b.token[sort]);
        const left = a.market[sort];
        const right = b.market[sort];
        if (left === null || right === null)
          return Number(left === null) - Number(right === null);
        return direction * (left - right);
      });
  }, [rows, search, filter, sort, ascending]);

  const pageCount = Math.ceil(filteredTokens.length / itemsPerPage);
  const effectivePage = Math.min(page, Math.max(pageCount - 1, 0));
  const offset = effectivePage * itemsPerPage;
  const currentItems = filteredTokens.slice(offset, offset + itemsPerPage);
  const waitingForWax = loadingStats || isLoading;

  return (
    <>
      <div className="cont_sec tab_sec token_sec token-catalog">
        <div className="token-list-heading">
          <h2 ref={headingRef} tabIndex={-1}>
            WAX Tokens
            {rows.length > 0 && (
              <span role="status">
                {filteredTokens.length === rows.length
                  ? rows.length
                  : `${filteredTokens.length} / ${rows.length}`}
              </span>
            )}
          </h2>
          <TokenSummary
            summary={summary}
            isLoading={isLoading}
            waitingForWax={waitingForWax}
          />
        </div>
        <TokenControls
          search={search}
          filter={filter}
          sort={sort}
          ascending={ascending}
          update={update}
          sortBy={sortBy}
        />
        <div className="token-table-wrap">
          <table className="token-table token-list" data-sort={sort}>
            <TokenHeaders sort={sort} ascending={ascending} sortBy={sortBy} />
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
                    {!Array.isArray(tokens)
                      ? "Token data unavailable."
                      : rows.length
                        ? "No matching tokens."
                        : "No tokens listed."}
                  </td>
                </tr>
              )}
              {currentItems.map(({ token, market }, index) => (
                <tr key={token.key}>
                  <td>{offset + index + 1}</td>
                  <td>
                    <Link
                      className="token-identity"
                      to={`/tokens/${token.key}`}
                      state={{ listSearch: params.toString() }}
                    >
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
                      <span>
                        {token.symbol}
                        {token.metadata?.name &&
                          token.metadata.name !== token.symbol && (
                            <small>{token.metadata.name}</small>
                          )}
                      </span>
                    </Link>
                  </td>
                  <td data-label="Market cap">
                    {usd(market.cap, true)}
                    {market.warning && (
                      <small className="token-warning">{market.warning}</small>
                    )}
                  </td>
                  <td data-label="Price (USD)">
                    {market.indicative && (
                      <span
                        title="Unreliable price"
                        aria-label="Unreliable price"
                      >
                        ≈
                      </span>
                    )}
                    {market.flagged ? "Flagged" : price(market.priceUsd)}
                    {!market.system && market.priceWax !== null && (
                      <small
                        className={
                          market.priceUsd === null
                            ? "token-fallback"
                            : undefined
                        }
                      >
                        {price(market.priceWax, config.token_symbol)}
                      </small>
                    )}
                  </td>
                  <td data-label="Change (24h)">
                    <Change value={market.change} />
                  </td>
                  <td data-label="Volume (24h)">{usd(market.volume, true)}</td>
                  <td data-label="Issued supply">
                    {amount(market.issued, token.symbol)}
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
          onPageChange={(next) => {
            update({ page: next ? String(next + 1) : "" });
            headingRef.current?.focus({ preventScroll: true });
            headingRef.current?.scrollIntoView?.();
          }}
          pageRangeDisplayed={5}
          pageCount={pageCount}
          page={effectivePage}
        />
      )}
    </>
  );
}

type SortProps = {
  sort: Sort;
  ascending: boolean;
  sortBy: (field: Sort) => void;
};

function TokenHeaders({ sort, ascending, sortBy }: SortProps) {
  return (
    <thead>
      <tr>
        {columns.map((field) => {
          const active = field === sort;
          const Arrow = active
            ? ascending
              ? ArrowUp
              : ArrowDown
            : ArrowUpDown;
          return (
            <th
              key={field}
              scope="col"
              aria-label={sorts[field]}
              aria-sort={
                active
                  ? field === "rank"
                    ? "other"
                    : ascending
                      ? "ascending"
                      : "descending"
                  : undefined
              }
            >
              <button
                type="button"
                aria-label={field === "rank" ? "Default ranking" : sorts[field]}
                onClick={() => sortBy(field)}
              >
                {field === "rank" ? "#" : sorts[field]}
                {field !== "rank" && <Arrow aria-hidden="true" size={14} />}
              </button>
            </th>
          );
        })}
      </tr>
    </thead>
  );
}

function TokenControls({
  search,
  filter,
  sort,
  ascending,
  update,
  sortBy,
}: SortProps & {
  search: string;
  filter: string;
  update: (changes: Record<string, string>) => void;
}) {
  return (
    <div className="token_search token-controls">
      <label className="token-search-field">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          placeholder="Symbol, name or contract"
          aria-label="Search tokens"
          value={search}
          onChange={(event) => update({ q: event.target.value })}
        />
      </label>
      <select
        aria-label="Filter tokens"
        value={filter}
        onChange={(event) =>
          update({
            filter: event.target.value === "all" ? "" : event.target.value,
          })
        }
      >
        <option value="all">{filters.all}</option>
        <optgroup label="USD price">
          <option value="priced">{filters.priced}</option>
          <option value="unpriced">{filters.unpriced}</option>
        </optgroup>
        <optgroup label="Cap estimate">
          <option value="included">{filters.included}</option>
          <option value="excluded">{filters.excluded}</option>
        </optgroup>
      </select>
      <div className="token-sort">
        <select
          aria-label="Sort tokens by"
          value={sort}
          onChange={(event) => sortBy(event.target.value as Sort)}
        >
          {columns.map((key) => (
            <option key={key} value={key}>
              {sorts[key]}
            </option>
          ))}
        </select>
        {sort !== "rank" && (
          <button
            type="button"
            aria-label={ascending ? "Sort descending" : "Sort ascending"}
            onClick={() => sortBy(sort)}
          >
            {ascending ? <ArrowUp size={17} /> : <ArrowDown size={17} />}
          </button>
        )}
      </div>
      {(search || filter !== "all" || sort !== "rank") && (
        <button
          type="button"
          className="token-reset"
          onClick={() => update({ q: "", filter: "", sort: "", order: "" })}
        >
          Reset
        </button>
      )}
    </div>
  );
}

function TokenSummary({
  summary,
  isLoading,
  waitingForWax,
}: {
  summary: ReturnType<typeof summarizeMarkets>;
  isLoading: boolean;
  waitingForWax: boolean;
}) {
  return (
    <div className="token-summary">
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
        {(isLoading || summary.subtotal !== null) && (
          <>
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
          </>
        )}
      </dl>
    </div>
  );
}

export default TokensList;
