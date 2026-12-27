import { ExternalLink } from "lucide-react";
import { useRef, useState } from "react";

import { TableHead } from "../../../../app/components/table-parts";
import TokenLogo from "../../../../app/components/token-logo";
import Pagination from "../../../../app/components/ui/Pagination";
import type useTokenLogos from "../../../../app/hooks/useTokenLogos";
import { useTranslation, numberFormatter } from "../../../../app/i18n";
import { amount, nonnegative, percent, type Pool, usd } from "../../market";

const pageSize = 25;
const compact = numberFormatter({
  notation: "compact",
  maximumSignificantDigits: 4,
});

function reserve(value: string | null, symbol: string) {
  const n = nonnegative(value);
  if (n === null) return null;
  return (
    <span title={amount(value, symbol)}>
      {compact.format(n)} {symbol}
    </span>
  );
}

type LogoResolver = ReturnType<typeof useTokenLogos>;

function PoolIdentity({
  pool,
  getLogoCandidates,
}: {
  pool: Pool;
  getLogoCandidates: LogoResolver;
}) {
  const { t } = useTranslation();

  const base = reserve(pool.baseReserve, pool.base);
  const quote = reserve(pool.quoteReserve, pool.quote);
  const label = `${pool.base}/${pool.quote}`;
  return (
    <div className="pool-identity">
      <div className="pool-logos">
        <TokenLogo
          contract={pool.baseContract}
          symbol={pool.base}
          candidates={getLogoCandidates(pool.baseContract, pool.base)}
          width={26}
          height={26}
        />
        <TokenLogo
          contract={pool.quoteContract}
          symbol={pool.quote}
          candidates={getLogoCandidates(pool.quoteContract, pool.quote)}
          width={26}
          height={26}
        />
      </div>
      <div>
        <div className="pool-name">
          {pool.active ? (
            <a
              href={`https://alcor.exchange/v/wax/swap/${encodeURIComponent(pool.pair)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {label} <ExternalLink size={12} aria-hidden="true" />
            </a>
          ) : (
            <>
              {label} <small>{t("tokens.inactive")}</small>
            </>
          )}
          {pool.fee != null && (
            <span className="pool-fee" title={t("tokens.swapFee")}>
              {percent(pool.fee)}
            </span>
          )}
        </div>
        {base && quote && (
          <small className="pool-reserves">
            <bdi dir="ltr">
              {base} + {quote}
            </bdi>
          </small>
        )}
      </div>
    </div>
  );
}

export default function TokenPools({
  pools,
  getLogoCandidates,
}: {
  pools: Pool[];
  getLogoCandidates: LogoResolver;
}) {
  const { t } = useTranslation();

  const [page, setPage] = useState(0);
  const tableRef = useRef<HTMLDivElement>(null);
  const pageCount = Math.ceil(pools.length / pageSize);
  const current = Math.min(page, pageCount - 1);
  return (
    <>
      <div className="token-table-wrap" id="pools" tabIndex={-1} ref={tableRef}>
        <table className="token-table token-pools">
          <TableHead
            columns={[
              "#",
              t("tokens.pool"),
              t("tokens.tvl"),
              t("tokens.volume24h"),
              t("tokens.apr"),
            ]}
          />
          <tbody>
            {pools
              .slice(current * pageSize, (current + 1) * pageSize)
              .map((pool) => (
                <tr key={pool.id}>
                  <td>#{pool.id}</td>
                  <td>
                    <PoolIdentity
                      pool={pool}
                      getLogoCandidates={getLogoCandidates}
                    />
                  </td>
                  <td data-label={t("tokens.tvl")}>{usd(pool.tvl, true)}</td>
                  <td data-label={t("tokens.volume24h")}>
                    {usd(pool.volume, true)}
                  </td>
                  <td data-label={t("tokens.apr")}>
                    <span className={pool.apr > 0 ? "token-gain" : undefined}>
                      {percent(pool.apr)}
                    </span>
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
          ariaLabel={t("tokens.poolPages")}
          onPageChange={(next) => {
            setPage(next);
            tableRef.current?.focus({ preventScroll: true });
            tableRef.current?.scrollIntoView?.();
          }}
        />
      )}
    </>
  );
}
