import { useQuery } from "@tanstack/react-query";
import { use, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router";

import { TableHead, LoadingRows } from "../../../../app/components/table-parts";
import { WalletContext } from "../../../../app/contexts/wallet-context";
import { useTranslation, numberLocale } from "../../../../app/i18n";
import ApiManager from "../../../../app/services/apiManager";
import { getMediaUrl } from "../../../../app/utilities/media";
import { randomNoImageByName } from "../../../../app/utilities/random";

//import proxiesData from "../../../../dummy-data/proxies.json";

const Proxies = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session } = wallet;
  //const [proxies, setProxies] = useState(proxiesData);
  const savedVoteProxy =
    wallet.walletAccount?.account?.voter_info?.proxy || null;
  const accountActor = session?.actor?.toString() ?? "";
  const [voteProxy, setVoteProxy] = useState(savedVoteProxy);
  const [syncedActor, setSyncedActor] = useState(accountActor);
  if (accountActor !== syncedActor) {
    setSyncedActor(accountActor);
    setVoteProxy(savedVoteProxy);
  }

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
  const [itemOffset, setItemOffset] = useState(0);

  const currentItems = useMemo(() => {
    if (!proxies) return [];
    return proxies.slice(0, itemOffset + itemsPerPage);
  }, [proxies, itemOffset, itemsPerPage]);

  const pageCount = proxies ? Math.ceil(proxies.length / itemsPerPage) : 0;

  // Invoke when user click to request another page.
  // const handlePageClick = (event) => {
  //   const newOffset = (event.selected * itemsPerPage) % proxies.length;

  //   setItemOffset(newOffset);
  // };
  const handlePageClick = (page) => {
    setPage(page);
    const newOffset = (page - 1) * itemsPerPage;

    setItemOffset(newOffset);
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
                        readOnly
                        onClick={() => {
                          setVoteProxy(proxy.account);
                        }}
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
