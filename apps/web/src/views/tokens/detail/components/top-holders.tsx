import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import Skeleton from "react-loading-skeleton";
import { Link, useParams } from "react-router";

import Icon from "../../../../app/components/ui/Icon";
import Pagination from "../../../../app/components/ui/Pagination";
import { useTranslation } from "../../../../app/i18n";
import ApiManager from "../../../../app/services/apiManager";
import { amount, nonnegative, percent, usd } from "../../market";
import TopHoldersChart from "./top-holders-chart";

const pageSize = 25;

type Props = {
  symbol: string;
  issued: number | null;
  priceUsd: number | null;
};

const TopHolders = ({ symbol, issued, priceUsd }: Props) => {
  const { t } = useTranslation();

  const { key } = useParams();
  const { data, isLoading } = useQuery({
    queryKey: ["tokens_topHolders", key],
    queryFn: () => ApiManager.getTokenTopHolders(key),
  });

  const holders = useMemo(() => {
    if (
      !Array.isArray(data) ||
      !data.every(
        (row) =>
          Array.isArray(row) && typeof row[0] === "string" && row[0].trim(),
      )
    )
      return null;
    return data
      .map(([account, raw]) => ({ account, raw, balance: nonnegative(raw) }))
      .sort((a, b) => (b.balance ?? -1) - (a.balance ?? -1))
      .map((holder, index) => ({ ...holder, rank: index + 1 }));
  }, [data]);

  if (isLoading) return <Skeleton height={200} />;
  if (!holders?.length)
    return (
      <>
        <h2>{t("tokens.holdersForSymbol", { symbol })}</h2>
        <p>
          {holders
            ? t("tokens.noHoldersReported")
            : t("tokens.holderDataUnavailable")}
        </p>
      </>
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
        {t("tokens.issuedSupplyDistribution")}
      </h2>
      {validSupply && complete ? (
        <TopHoldersChart holders={holders.slice(0, 10)} issued={issued} />
      ) : (
        <p className="token-note">{t("tokens.distributionUnavailable")}</p>
      )}
      <HolderTable
        holders={holders}
        issued={validSupply ? issued : null}
        priceUsd={priceUsd}
        symbol={symbol}
      />
    </>
  );
};

type Holder = {
  account: string;
  raw: string | number;
  balance: number | null;
  rank: number;
};

function HolderTable({
  holders,
  issued,
  priceUsd,
  symbol,
}: Props & { holders: Holder[] }) {
  const { t } = useTranslation();

  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const search = query.trim().toLowerCase();
  const matches = holders.filter(({ account }) =>
    account.toLowerCase().includes(search),
  );
  const pageCount = Math.ceil(matches.length / pageSize);
  const current = Math.min(page, Math.max(0, pageCount - 1));
  const offset = current * pageSize;
  return (
    <>
      <div className="token_search holder-search">
        <h2 ref={headingRef} tabIndex={-1}>
          {t("tokens.holderCount", { count: holders.length, symbol })}
        </h2>
        {holders.length > 1 && (
          <input
            type="search"
            aria-label={t("tokens.searchTopHolders")}
            placeholder={t("tokens.searchTopHolders")}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
          />
        )}
      </div>
      {!matches.length ? (
        <p role="status">{t("tokens.noMatchingHolders")}</p>
      ) : (
        <>
          <div className="token-table-wrap">
            <table className="token-table token-holders">
              <thead>
                <tr>
                  <th>{t("common.rank")}</th>
                  <th>{t("common.account")}</th>
                  <th>{t("tokens.owned", { symbol })}</th>
                  <th>{t("tokens.estValueUsd")}</th>
                  <th>{t("tokens.issuedSupplyPercent")}</th>
                </tr>
              </thead>
              <tbody>
                {matches
                  .slice(offset, offset + pageSize)
                  .map(({ account, balance, raw, rank }) => (
                    <tr key={account}>
                      <td>{amount(rank)}</td>
                      <td>
                        <Link to={`/account/${account}`}>{account}</Link>
                      </td>
                      <td data-label={t("tokens.owned", { symbol })}>
                        {amount(raw)}
                      </td>
                      <td data-label={t("tokens.estValueUsd")}>
                        {usd(
                          balance !== null && priceUsd !== null
                            ? balance * priceUsd
                            : null,
                        )}
                      </td>
                      <td data-label={t("tokens.issuedSupply")}>
                        {percent(
                          issued !== null && balance !== null
                            ? (balance / issued) * 100
                            : null,
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && (
            <Pagination
              page={current}
              pageCount={pageCount}
              ariaLabel={t("tokens.holderPages")}
              onPageChange={(next) => {
                setPage(next);
                headingRef.current?.focus({ preventScroll: true });
                headingRef.current?.scrollIntoView?.();
              }}
            />
          )}
        </>
      )}
    </>
  );
}

export default TopHolders;
