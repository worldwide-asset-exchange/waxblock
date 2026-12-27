import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";

import { TableHead, LoadingRows } from "../../../../app/components/table-parts";
import { useTranslation, numberLocale } from "../../../../app/i18n";
import ApiManager from "../../../../app/services/apiManager";
import { getMediaUrl } from "../../../../app/utilities/media";
import { randomNoImageByName } from "../../../../app/utilities/random";

const Proxies = React.memo(function Proxies() {
  const { t } = useTranslation();

  const {
    //  isLoading,
    // error,
    data: proxies,
    refetch,
  } = useQuery({
    queryKey: [`proxies`],
    queryFn: () => ApiManager.getProxies(),
    enabled: false,
  });

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      refetch();
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [refetch]);

  const itemsPerPage = 100;
  const [page, setPage] = useState(1);

  const pageCount = useMemo(
    () => (proxies ? Math.ceil(proxies.length / itemsPerPage) : 0),
    [proxies, itemsPerPage],
  );

  const currentItems = useMemo(
    () => (proxies ? proxies.slice(0, page * itemsPerPage) : []),
    [proxies, page, itemsPerPage],
  );

  const handlePageClick = (nextPage) => {
    setPage(nextPage);
  };

  return (
    <>
      <table>
        <TableHead
          columns={[
            t("common.rank"),
            t("common.account"),
            t("common.totalWax"),
            t("home.proxiedAccounts"),
            t("home.votingFor"),
          ]}
        />
        <tbody>
          {!proxies && <LoadingRows columns={5} />}
          {currentItems.map((proxy) => (
            <tr key={proxy.account}>
              <td>{proxy.rank}</td>
              <td>
                <div style={{ display: "inline-flex" }}>
                  <img
                    src={
                      getMediaUrl(proxy.logo_256) ||
                      `/${randomNoImageByName(proxy.account)}`
                    }
                    alt=""
                    // width={30}
                    // height={30}
                    style={{ width: "30px" }}
                  />
                  <Link
                    to={`/account/${proxy.account}`}
                    style={{ position: "relative", left: "10px" }}
                  >
                    {proxy.account}
                  </Link>
                </div>
              </td>
              <td>{proxy.proxied_eos.toLocaleString(numberLocale)}</td>
              <td>{proxy.vote_count.toLocaleString(numberLocale)}</td>
              <td>{proxy.producer_count.toLocaleString(numberLocale)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {page + 1 <= pageCount ? (
        <div style={{ textAlign: "center" }}>
          <button
            type="button"
            className="more_btn"
            onClick={() => {
              handlePageClick(page + 1);
            }}
          >
            {t("common.viewMore")}
          </button>
        </div>
      ) : null}
    </>
  );
});

export default Proxies;
