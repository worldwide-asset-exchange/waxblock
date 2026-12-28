import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { startTransition, useMemo, useOptimistic, useRef } from "react";
import Skeleton from "react-loading-skeleton";
import { Link, useSearchParams } from "react-router";

import TokenLogo from "../../../app/components/token-logo";
import Pagination from "../../../app/components/ui/Pagination";
import config from "../../../app/config";
import useTokenLogos from "../../../app/hooks/useTokenLogos";
import { useTranslation } from "../../../app/i18n";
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
  rank: "common.rank",
  symbol: "common.token",
  cap: "common.marketCap",
  priceUsd: "tokens.priceUsd",
  change: "tokens.dailyChange",
  volume: "tokens.dailyVolume",
  issued: "tokens.issuedSupply",
  account: "common.contract",
} as const;
const filters = {
  all: "tokens.allTokens",
  priced: "tokens.priced",
  unpriced: "tokens.unpriced",
  included: "tokens.included",
  excluded: "tokens.excluded",
} as const;

type Sort = keyof typeof sorts;
const columns = Object.keys(sorts) as Sort[];

function TokensList() {
  const { t } = useTranslation();

  if (config.network_type !== "mainnet") {
    return (
      <div className="cont_sec token_sec">
        <h1 className="page-heading">{t("tokens.waxTokens")}</h1>
        <p>
          {t("tokens.listingsUnavailable", { network: config.network_type })}
        </p>
      </div>
    );
  }
  return <MainnetTokens />;
}

function MainnetTokens() {
  const { t } = useTranslation();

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
          <h1 className="page-heading" ref={headingRef} tabIndex={-1}>
            {t("tokens.waxTokens")}
            {rows.length > 0 && (
              <span role="status" dir="ltr">
                {filteredTokens.length === rows.length
                  ? amount(rows.length)
                  : t("tokens.filteredCount", {
                      shown: amount(filteredTokens.length),
                      total: amount(rows.length),
                    })}
              </span>
            )}
          </h1>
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
                      ? t("tokens.tokenDataUnavailable")
                      : rows.length
                        ? t("tokens.noMatchingTokens")
                        : t("tokens.noTokensListed")}
                  </td>
                </tr>
              )}
              {currentItems.map(({ token, market }, index) => (
                <tr key={token.key}>
                  <td>{amount(offset + index + 1)}</td>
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
                  <td data-label={t("common.marketCap")}>
                    {usd(market.cap, true)}
                    {market.warning && (
                      <small className="token-warning">
                        {t(market.warning)}
                      </small>
                    )}
                  </td>
                  <td data-label={t("tokens.priceUsd")}>
                    {market.indicative && (
                      <span
                        title={t("tokens.unreliablePrice")}
                        aria-label={t("tokens.unreliablePrice")}
                      >
                        ≈
                      </span>
                    )}
                    {market.flagged
                      ? t("tokens.flagged")
                      : price(market.priceUsd)}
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
                  <td data-label={t("tokens.change24h")}>
                    <Change value={market.change} />
                  </td>
                  <td data-label={t("tokens.volume24h")}>
                    {usd(market.volume, true)}
                  </td>
                  <td data-label={t("tokens.issuedSupply")}>
                    <bdi dir="ltr">{amount(market.issued, token.symbol)}</bdi>
                  </td>
                  <td data-label={t("common.contract")}>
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
  const { t } = useTranslation();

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
              aria-label={t(sorts[field])}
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
              <span className="mobile-column-label">{t(sorts[field])}</span>
              <button
                type="button"
                aria-label={
                  field === "rank"
                    ? t("tokens.defaultRanking")
                    : t(sorts[field])
                }
                onClick={() => sortBy(field)}
              >
                {field === "rank" ? "#" : t(sorts[field])}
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
  const { t } = useTranslation();

  return (
    <div className="token_search token-controls">
      <label className="token-search-field">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          placeholder={t("tokens.symbolNameOrContract")}
          aria-label={t("tokens.searchTokens")}
          value={search}
          onChange={(event) => update({ q: event.target.value })}
        />
      </label>
      <select
        aria-label={t("tokens.filterTokens")}
        value={filter}
        onChange={(event) =>
          update({
            filter: event.target.value === "all" ? "" : event.target.value,
          })
        }
      >
        <option value="all">{t(filters.all)}</option>
        <optgroup label={t("tokens.usdPrice")}>
          <option value="priced">{t(filters.priced)}</option>
          <option value="unpriced">{t(filters.unpriced)}</option>
        </optgroup>
        <optgroup label={t("tokens.capEstimate")}>
          <option value="included">{t(filters.included)}</option>
          <option value="excluded">{t(filters.excluded)}</option>
        </optgroup>
      </select>
      <div className="token-sort">
        <select
          aria-label={t("tokens.sortTokensBy")}
          value={sort}
          onChange={(event) => sortBy(event.target.value as Sort)}
        >
          {columns.map((key) => (
            <option key={key} value={key}>
              {t(sorts[key])}
            </option>
          ))}
        </select>
        {sort !== "rank" && (
          <button
            type="button"
            aria-label={
              ascending ? t("tokens.sortDescending") : t("tokens.sortAscending")
            }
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
          {t("tokens.reset")}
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
  const { t } = useTranslation();

  return (
    <div className="token-summary">
      <dl>
        <div>
          <dt>{t("common.waxPrice")}</dt>
          <dd>
            {waitingForWax && summary.waxPrice === null ? (
              <Skeleton />
            ) : (
              price(summary.waxPrice)
            )}
          </dd>
        </div>
        <div>
          <dt>{t("tokens.waxMarketCap")}</dt>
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
              <dt>{t("tokens.otherTokensEst")}</dt>
              <dd>{isLoading ? <Skeleton /> : usd(summary.subtotal)}</dd>
            </div>
            <div>
              <dt>{t("tokens.combinedCapEst")}</dt>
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
