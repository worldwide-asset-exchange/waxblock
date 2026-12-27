import { useQuery } from "@tanstack/react-query";
import { use, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router";

import { TableHead, LoadingRows } from "../../../app/components/table-parts";
import { WalletContext } from "../../../app/contexts/wallet-context";
import { useTranslation, numberLocale } from "../../../app/i18n";
import ApiManager from "../../../app/services/apiManager";
import { getMediaUrl } from "../../../app/utilities/media";
import { randomNoImageByName } from "../../../app/utilities/random";

//import proxiesData from "../../../dummy-data/proxies.json";

const Proxies = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session } = wallet;
  //const [proxies, setProxies] = useState(proxiesData);
  const accountName = wallet.walletAccount?.account?.account_name;
  const defaultVoteProxy =
    wallet.walletAccount?.account?.voter_info?.proxy || null;
  const [editedVoteProxy, setEditedVoteProxy] = useState(undefined);
  const [lastAccount, setLastAccount] = useState(accountName);

  if (accountName !== lastAccount) {
    setLastAccount(accountName);
    setEditedVoteProxy(undefined);
  }

  const voteProxy =
    editedVoteProxy !== undefined ? editedVoteProxy : defaultVoteProxy;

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

  const handleClick = () => {
    wallet.submitTransaction({
      type: "voteproducer",
      actions: [
        {
          account: "eosio",
          name: "voteproducer",
          data: {
            voter: session ? session.actor.toString() : "",
            proxy: voteProxy,
            producers: [],
          },
        },
      ],
    });
  };

  const itemsPerPage = 100;
  const [page, setPage] = useState(1);

  const pageCount = proxies ? Math.ceil(proxies.length / itemsPerPage) : 0;

  const currentItems = useMemo(() => {
    if (!proxies) return [];
    return proxies.slice(0, page * itemsPerPage);
  }, [proxies, page, itemsPerPage]);

  const handlePageClick = (nextPage) => {
    setPage(nextPage);
  };

  return (
    <>
      <Helmet>
        <title>{t("vote.voteProxiesWalletWaxExplorer")}</title>
      </Helmet>

      <div id="proxies" className="forms_type active">
        <h3>
          {t("vote.selectedProxy")} {voteProxy}
          <input
            type="button"
            className="side_btn"
            value={t("vote.vote")}
            onClick={() => handleClick()}
          />
          {/* <span className="select-ct">(1 Selected)</span> */}
        </h3>

        <div className="proxies_inner">
          <table>
            <TableHead
              columns={[
                t("common.select"),
                t("common.rank"),
                t("common.account"),
                t("common.totalWax"),
                t("vote.proxiedAccounts"),
                t("vote.votingFor"),
              ]}
            />
            <tbody>
              {!proxies && <LoadingRows columns={6} />}
              {currentItems.map((proxy) => (
                <tr key={proxy.account}>
                  <td>
                    <span className="radiobtn">
                      <input
                        type="radio"
                        name="voterProxy"
                        id={proxy.account}
                        checked={voteProxy === proxy.account ? true : false}
                        onChange={() => setEditedVoteProxy(proxy.account)}
                      />
                      <label htmlFor={proxy.account}>{t("common.proxy")}</label>
                    </span>
                  </td>
                  <td>{proxy.rank}</td>
                  <td>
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
        </div>
      </div>
    </>
  );
};

export default Proxies;
