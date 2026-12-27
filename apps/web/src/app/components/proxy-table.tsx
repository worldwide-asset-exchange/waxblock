import { useQuery } from "@tanstack/react-query";
import { memo, useEffect, useState } from "react";
import { Link } from "react-router";

import { numberLocale, useTranslation } from "../i18n";
import ApiManager from "../services/apiManager";
import AccountLogo from "./account-logo";
import { LoadingRows, TableHead } from "./table-parts";

type ProxyRow = {
  account: string;
  rank: number;
  logo_256?: string;
  proxied_eos: number;
  vote_count: number;
  producer_count: number;
};

const pageSize = 100;

export default memo(function ProxyTable({
  selection,
}: {
  selection?: { value: string | null; onChange: (account: string) => void };
}) {
  const { t } = useTranslation();
  const { data: proxies, refetch } = useQuery<ProxyRow[]>({
    queryKey: ["proxies"],
    queryFn: () => ApiManager.getProxies(),
    enabled: false,
  });

  useEffect(() => {
    const timeoutId = setTimeout(() => refetch(), 500);
    return () => clearTimeout(timeoutId);
  }, [refetch]);

  const [limit, setLimit] = useState(pageSize);
  const columns = [
    t("common.rank"),
    t("common.account"),
    t("common.totalWax"),
    t("common.proxiedAccounts"),
    t("common.votingFor"),
  ];
  if (selection) columns.unshift(t("common.select"));

  return (
    <>
      <table>
        <TableHead columns={columns} />
        <tbody>
          {!proxies && <LoadingRows columns={columns.length} />}
          {proxies?.slice(0, limit).map((proxy) => {
            const account = (
              <>
                <AccountLogo logo={proxy.logo_256} account={proxy.account} />
                <Link
                  to={`/account/${proxy.account}`}
                  style={{ position: "relative", left: "10px" }}
                >
                  {proxy.account}
                </Link>
              </>
            );
            return (
              <tr key={proxy.account}>
                {selection && (
                  <td>
                    <span className="radiobtn">
                      <input
                        type="radio"
                        name="voterProxy"
                        id={proxy.account}
                        checked={selection.value === proxy.account}
                        readOnly
                        onClick={() => selection.onChange(proxy.account)}
                      />
                      <label htmlFor={proxy.account}>{t("common.proxy")}</label>
                    </span>
                  </td>
                )}
                <td>{proxy.rank}</td>
                <td>
                  {selection ? (
                    account
                  ) : (
                    <div style={{ display: "inline-flex" }}>{account}</div>
                  )}
                </td>
                <td>{proxy.proxied_eos.toLocaleString(numberLocale)}</td>
                <td>{proxy.vote_count.toLocaleString(numberLocale)}</td>
                <td>{proxy.producer_count.toLocaleString(numberLocale)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {proxies?.length > limit && (
        <div style={{ textAlign: "center" }}>
          <button
            type="button"
            className="more_btn"
            onClick={() => setLimit(limit + pageSize)}
          >
            {t("common.viewMore")}
          </button>
        </div>
      )}
    </>
  );
});
