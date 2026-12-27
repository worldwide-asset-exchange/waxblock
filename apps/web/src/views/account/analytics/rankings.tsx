import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import config from "../../../app/config";
import { useTranslation } from "../../../app/i18n";
import { numberFormat } from "../../../app/utilities/format";
import Amount from "./amount";
import { share } from "./format";
import type { Analytics, Partner } from "./history";

export default function Rankings({ data }: { data: Analytics }) {
  const { t } = useTranslation();
  return (
    <div className="analytics-rankings">
      <section>
        <h3>{t("account.topContracts")}</h3>
        <div className="analytics-contract-head">
          <span>{t("common.contract")}</span>
          <span>{t("account.contractShare")}</span>
        </div>
        <ol>
          {data.contracts.map(([name, count]) => (
            <li key={name}>
              <Link to={`/account/${name}`}>
                <bdi>{name}</bdi>
              </Link>
              <span aria-hidden="true" className="analytics-track">
                <span style={{ width: (100 * count) / data.actions + "%" }} />
              </span>
              <span>{numberFormat(count)}</span>
              <span>{share.format(count / data.actions)}</span>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h3>{t("account.counterparties", { symbol: config.token_symbol })}</h3>
        {data.counterparties.length ? (
          <Counterparties partners={data.counterparties} />
        ) : (
          <p>{t("account.noTransfers")}</p>
        )}
      </section>
    </div>
  );
}

const columns = ["name", "transfers", "incoming", "outgoing", "net"] as const;
function Counterparties({ partners }: { partners: Partner[] }) {
  const { t } = useTranslation();
  const [sort, setSort] = useState<keyof Partner>("transfers");
  const [ascending, setAscending] = useState(false);
  const [page, setPage] = useState(0);
  const pageSize = 5;
  const rows = [...partners].sort((a, b) => {
    const x = a[sort];
    const y = b[sort];
    if (x === y) return a.name.localeCompare(b.name);
    return (x < y ? -1 : 1) * (ascending ? 1 : -1);
  });
  const labels = {
    name: t("common.account"),
    transfers: t("account.transfers"),
    incoming: t("account.received"),
    outgoing: t("account.sent"),
    net: t("account.netFlow"),
  };
  function changeSort(key: keyof Partner) {
    setAscending(sort === key ? !ascending : key === "name");
    setSort(key);
    setPage(0);
  }
  return (
    <>
      <div className="analytics-sort">
        <label htmlFor="analytics-sort">{t("account.sortBy")}</label>
        <select
          id="analytics-sort"
          value={sort}
          onChange={(event) => changeSort(event.target.value as keyof Partner)}
        >
          {columns.map((key) => (
            <option key={key} value={key}>
              {labels[key]}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label={
            ascending ? t("account.descending") : t("account.ascending")
          }
          onClick={() => changeSort(sort)}
        >
          {ascending ? (
            <ArrowUp size={16} aria-hidden="true" />
          ) : (
            <ArrowDown size={16} aria-hidden="true" />
          )}
        </button>
      </div>
      <table
        className="analytics-partners"
        aria-label={t("account.counterparties", {
          symbol: config.token_symbol,
        })}
      >
        <thead>
          <tr>
            {columns.map((key) => {
              const Icon =
                sort !== key ? ArrowUpDown : ascending ? ArrowUp : ArrowDown;
              return (
                <th
                  key={key}
                  scope="col"
                  aria-sort={
                    sort === key
                      ? ascending
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                >
                  <button type="button" onClick={() => changeSort(key)}>
                    {labels[key]}
                    <Icon size={13} aria-hidden="true" />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.slice(page * pageSize, (page + 1) * pageSize).map((row) => (
            <tr key={row.name}>
              <th scope="row">
                <Link to={`/account/${row.name}`}>
                  <bdi>{row.name}</bdi>
                </Link>
              </th>
              <td>
                <span>{labels.transfers}</span>
                {numberFormat(row.transfers)}
              </td>
              {(["incoming", "outgoing", "net"] as const).map((key) => (
                <td
                  key={key}
                  className={
                    key !== "net" || !row.net
                      ? ""
                      : row.net > 0n
                        ? "analytics-in"
                        : "analytics-out"
                  }
                >
                  <span>{labels[key]}</span>
                  <Amount units={row[key]} signed={key === "net"} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > pageSize && (
        <div className="activity-pages">
          <button
            type="button"
            aria-label={t("common.previousPage")}
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            ‹
          </button>
          <span role="status">
            {t("account.pageOf", {
              page: numberFormat(page + 1),
              total: numberFormat(Math.ceil(rows.length / pageSize)),
            })}
          </span>
          <button
            type="button"
            aria-label={t("common.nextPage")}
            disabled={(page + 1) * pageSize >= rows.length}
            onClick={() => setPage(page + 1)}
          >
            ›
          </button>
        </div>
      )}
    </>
  );
}
