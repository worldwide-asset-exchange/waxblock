import { Tabs } from "@base-ui/react/tabs";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Trash2,
} from "lucide-react";
import { useId, useState } from "react";
import JdenticonModule from "react-jdenticon";
import { Link } from "react-router";

import TokenLogo from "../../app/components/token-logo";
import config from "../../app/config";
import type useTokenLogos from "../../app/hooks/useTokenLogos";
import { numberFormatter, useTranslation } from "../../app/i18n";
import { isSystemToken } from "../../app/utilities/tokens";
import { usd } from "../tokens/market";
import { formatUnits, type summarize } from "./balances";
import type { Entry, PortfolioState } from "./use-portfolio";

const Jdenticon =
  typeof JdenticonModule === "function"
    ? JdenticonModule
    : JdenticonModule.default;
const percent = numberFormatter({ style: "percent", maximumFractionDigits: 1 });
type Summary = ReturnType<typeof summarize>;
type GetLogos = ReturnType<typeof useTokenLogos>;
type Row = {
  entry: Entry;
  summary?: Summary;
  failed: boolean;
  fetching: boolean;
  retry: () => void;
  missingTokens?: boolean;
  missingStake?: boolean;
};
type Props = {
  portfolio: PortfolioState;
  summary?: Summary;
  rows: Row[];
  getLogos?: GetLogos;
};
type Sort = "name" | "liquid" | "value";
function Mask() {
  const { t } = useTranslation();
  return (
    <span role="img" aria-label={t("portfolio.hidden")}>
      ••••
    </span>
  );
}

function sortValue(row: Row, by: Sort) {
  if (by === "name") return row.entry.name;
  return by === "liquid" ? row.summary?.liquid : row.summary?.totalUsd;
}

function compare(a: Row, b: Row, by: Sort, ascending: boolean) {
  const first = sortValue(a, by);
  const second = sortValue(b, by);
  if (first === second) return a.entry.name.localeCompare(b.entry.name);
  if (first === undefined) return 1;
  if (second === undefined) return -1;
  return (first < second ? -1 : 1) * (ascending ? 1 : -1);
}

export default function Holdings({
  portfolio,
  summary,
  rows,
  getLogos,
}: Props) {
  const { t } = useTranslation();
  const [tab, setTab] = useState("accounts");
  const [sort, setSort] = useState<Sort>(
    config.network_type === "mainnet" ? "value" : "liquid",
  );
  const [ascending, setAscending] = useState(false);
  const { hidden } = portfolio;
  const direction = t(
    ascending ? "tokens.sortDescending" : "tokens.sortAscending",
  );
  const ordered = [...rows].sort((a, b) =>
    hidden ? compare(a, b, "name", true) : compare(a, b, sort, ascending),
  );
  return (
    <>
      {summary && (
        <Combined
          summary={summary}
          hidden={hidden}
          showTokens={() => setTab("tokens")}
        />
      )}
      <Tabs.Root value={tab} onValueChange={(value) => setTab(String(value))}>
        <div className="portfolio-toolbar">
          <Tabs.List aria-label={t("portfolio.title")}>
            <Tabs.Tab value="accounts">
              {t("common.accounts")} <span>{rows.length}</span>
            </Tabs.Tab>
            <Tabs.Tab value="tokens">
              {t("common.tokens")} <span>{summary?.tokens.length}</span>
            </Tabs.Tab>
          </Tabs.List>
          {tab === "accounts" && rows.length > 1 && !hidden && (
            <div className="portfolio-controls portfolio-sort">
              <span className="portfolio-sort-field">
                <select
                  aria-label={t("portfolio.sort")}
                  value={sort}
                  onChange={(event) => {
                    const next = event.target.value as Sort;
                    setSort(next);
                    setAscending(next === "name");
                  }}
                >
                  {config.network_type === "mainnet" && (
                    <option value="value">{t("portfolio.sortValue")}</option>
                  )}
                  <option value="liquid">{t("portfolio.liquid")}</option>
                  <option value="name">{t("common.name")}</option>
                </select>
                <ChevronDown size={16} aria-hidden />
              </span>
              <button
                type="button"
                title={direction}
                aria-label={direction}
                onClick={() => setAscending(!ascending)}
              >
                {ascending ? (
                  <ArrowUp size={16} aria-hidden />
                ) : (
                  <ArrowDown size={16} aria-hidden />
                )}
              </button>
            </div>
          )}
        </div>
        <Tabs.Panel value="accounts">
          <div className="account-grid column-labels" aria-hidden>
            <span>{t("common.account")}</span>
            <span>{t("portfolio.liquid")}</span>
            <span>{t("account.staked")}</span>
            <span>{t("account.refunding")}</span>
            <span>{t("portfolio.value")}</span>
            <span>{t("portfolio.share")}</span>
          </div>
          {ordered.map((row) => (
            <AccountRow
              key={row.entry.name}
              row={row}
              portfolio={portfolio}
              total={summary?.totalUsd}
              getLogos={getLogos}
            />
          ))}
        </Tabs.Panel>
        <Tabs.Panel value="tokens">
          {summary ? (
            <TokenTable summary={summary} hidden={hidden} getLogos={getLogos} />
          ) : (
            <p>
              {rows.some((row) => row.fetching)
                ? t("portfolio.loading")
                : t("account.dataUnavailable")}
            </p>
          )}
        </Tabs.Panel>
      </Tabs.Root>
    </>
  );
}

function Combined({
  summary,
  hidden,
  showTokens,
}: {
  summary: Summary;
  hidden: boolean;
  showTokens: () => void;
}) {
  const { t } = useTranslation();
  const { liquid, staked, refunding, totalUsd, unpriced } = summary;
  const symbol = config.token_symbol;
  const mainnet = config.network_type === "mainnet";
  const breakdown: [string, bigint][] = [
    [t("portfolio.total", { symbol }), liquid + staked + refunding],
    [t("portfolio.liquid"), liquid],
    [t("account.staked"), staked],
    [t("account.refunding"), refunding],
  ];
  return (
    <section
      className="portfolio-combined"
      aria-label={t("portfolio.combined")}
    >
      <dl>
        <div className="portfolio-worth">
          <dt>{t("portfolio.value")}</dt>
          <dd>
            {hidden ? (
              <Mask />
            ) : totalUsd === undefined ? (
              <small>{t("common.usdUnavailable")}</small>
            ) : (
              <bdi dir="ltr">{usd(totalUsd)}</bdi>
            )}
          </dd>
        </div>
        {breakdown.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <bdi dir="ltr">
                {hidden ? <Mask /> : formatUnits(value)} {symbol}
              </bdi>
            </dd>
          </div>
        ))}
      </dl>
      <div className="portfolio-note">
        <p>{t(mainnet ? "portfolio.pricing" : "portfolio.noPrices")}</p>
        {mainnet && unpriced > 0 && (
          <button type="button" onClick={showTokens}>
            {t("portfolio.unpriced", { count: unpriced })}
            <ChevronRight size={15} aria-hidden />
          </button>
        )}
      </div>
    </section>
  );
}

function AccountRow({
  row,
  portfolio,
  total,
  getLogos,
}: {
  row: Row;
  portfolio: PortfolioState;
  total?: number;
  getLogos?: GetLogos;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  const { entry, summary, failed, fetching, missingStake, missingTokens } = row;
  const { name, label } = entry;
  return (
    <section className="portfolio-account" aria-label={name}>
      <div className="account-grid">
        <div className="portfolio-identity">
          <button
            type="button"
            aria-label={t("portfolio.details", { name })}
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
          >
            <ChevronRight size={17} aria-hidden />
            <span aria-hidden>
              <Jdenticon size="28" value={name} />
            </span>
          </button>
          <Link to={"/account/" + name}>
            {label && (
              <strong>
                <bdi>{label}</bdi>
              </strong>
            )}
            <bdi>{name}</bdi>
          </Link>
        </div>
        {summary ? (
          <RowAmounts
            summary={summary}
            total={total}
            hidden={portfolio.hidden}
          />
        ) : (
          <span className="load-state" role="status">
            {failed ? t("portfolio.failed") : t("portfolio.loading")}
          </span>
        )}
      </div>
      {(failed || missingTokens || missingStake) && (
        <div className="portfolio-controls portfolio-warning">
          {missingTokens && <span>{t("portfolio.missingTokens")}</span>}
          {missingStake && <span>{t("portfolio.missingStake")}</span>}
          <button
            type="button"
            aria-label={t("portfolio.retry", { name })}
            disabled={fetching}
            onClick={() => row.retry()}
          >
            {t("common.retry")}
          </button>
        </div>
      )}
      <div id={id} hidden={!open} className="portfolio-details">
        {open && (
          <>
            <EditAccount entry={entry} portfolio={portfolio} />
            {summary && (
              <TokenTable
                summary={summary}
                hidden={portfolio.hidden}
                getLogos={getLogos}
              />
            )}
          </>
        )}
      </div>
    </section>
  );
}

function RowAmounts({
  summary,
  total,
  hidden,
}: {
  summary: Summary;
  total?: number;
  hidden: boolean;
}) {
  const { t } = useTranslation();
  const { liquid, staked, refunding, totalUsd } = summary;
  const share =
    !hidden && total > 0 && totalUsd !== undefined
      ? Math.min(1, totalUsd / total)
      : undefined;
  const amounts: [string, bigint][] = [
    [t("portfolio.liquid"), liquid],
    [t("account.staked"), staked],
    [t("account.refunding"), refunding],
  ];
  return (
    <>
      {amounts.map(([label, value]) => (
        <div className="row-amount" key={label}>
          <small>{label}</small>
          <bdi dir="ltr">
            {hidden ? <Mask /> : formatUnits(value)} {config.token_symbol}
          </bdi>
        </div>
      ))}
      <strong className="row-value">
        <small>{t("portfolio.value")}</small>
        {hidden ? (
          <Mask />
        ) : totalUsd === undefined ? (
          t("common.usdUnavailable")
        ) : (
          <bdi dir="ltr">{usd(totalUsd)}</bdi>
        )}
      </strong>
      <div className="row-share">
        <small>{t("portfolio.share")}</small>
        {share === undefined ? (
          hidden ? (
            <Mask />
          ) : (
            "—"
          )
        ) : (
          <>
            <bdi>{percent.format(share)}</bdi>
            <span aria-hidden>
              <span style={{ width: share * 100 + "%" }} />
            </span>
          </>
        )}
      </div>
    </>
  );
}

function EditAccount({
  entry,
  portfolio,
}: {
  entry: Entry;
  portfolio: PortfolioState;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [saved, setSaved] = useState(false);
  return (
    <div className="portfolio-heading">
      <form
        className="portfolio-controls"
        onSubmit={(event) => {
          event.preventDefault();
          const field = event.currentTarget.elements.namedItem(
            "label",
          ) as HTMLInputElement;
          field.value = field.value.trim();
          portfolio.rename(entry.name, field.value);
          setSaved(true);
        }}
      >
        <label htmlFor={id}>{t("portfolio.label")}</label>
        <input
          id={id}
          name="label"
          defaultValue={entry.label}
          maxLength={40}
          autoComplete="off"
          onChange={() => setSaved(false)}
        />
        <button type="submit">{t("portfolio.save")}</button>
        {saved && !portfolio.storageError && (
          <span role="status">
            {t(entry.label ? "portfolio.saved" : "portfolio.cleared")}
          </span>
        )}
      </form>
      <button
        type="button"
        className="portfolio-remove"
        aria-label={t("navigation.removeAccountFromThisList", {
          actor: entry.name,
        })}
        onClick={() => portfolio.remove(entry)}
      >
        <Trash2 size={15} aria-hidden />
        {t("portfolio.remove")}
      </button>
    </div>
  );
}

function TokenTable({
  summary,
  hidden,
  getLogos,
}: {
  summary: Summary;
  hidden: boolean;
  getLogos?: GetLogos;
}) {
  const { t } = useTranslation();
  const tokens = [...summary.tokens].sort((a, b) => {
    if (!hidden) {
      const coreFirst =
        Number(isSystemToken(b.contract, b.symbol)) -
        Number(isSystemToken(a.contract, a.symbol));
      if (coreFirst) return coreFirst;
      if (a.usd !== b.usd) return (b.usd ?? -1) - (a.usd ?? -1);
    }
    return (
      a.symbol.localeCompare(b.symbol) || a.contract.localeCompare(b.contract)
    );
  });
  return (
    <table aria-label={t("portfolio.assets")}>
      <thead>
        <tr>
          <th scope="col">{t("common.token")}</th>
          <th scope="col">{t("common.totalBalance")}</th>
          <th scope="col">{t("tokens.estValueUsd")}</th>
        </tr>
      </thead>
      <tbody>
        {tokens.map((token) => (
          <tr key={token.key}>
            <th scope="row">
              <div className="token-identity">
                <TokenLogo
                  symbol={token.symbol}
                  contract={token.contract}
                  candidates={getLogos?.(token.contract, token.symbol) ?? []}
                  width={30}
                  height={30}
                />
                <span>
                  <bdi>{token.symbol}</bdi>
                  <Link to={"/account/" + token.contract}>
                    {token.contract}
                  </Link>
                </span>
              </div>
            </th>
            <td>
              <bdi dir="ltr">
                {hidden ? <Mask /> : formatUnits(token.units)}
              </bdi>
            </td>
            <td>
              {hidden ? (
                <Mask />
              ) : token.usd === undefined ? (
                <span>{t("tokens.unpriced")}</span>
              ) : (
                <bdi dir="ltr">{usd(token.usd)}</bdi>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
