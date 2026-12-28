import { useState } from "react";
import { use } from "react";
import { Helmet } from "react-helmet-async";

import Icon from "../../app/components/ui/Icon";
import ScrollableTable from "../../app/components/ui/ScrollableTable";
import config from "../../app/config";
import { WalletContext } from "../../app/contexts/wallet-context";
import { useNameBids } from "../../app/hooks/useNameBids";
import { useTranslation } from "../../app/i18n";
import { tokenInputFormat } from "../../app/utilities/format";
import ClaimBids from "./components/claimbids";
import CurrentBids from "./components/currentbids";

const Namebids = () => {
  const { t } = useTranslation();

  const [activeTab, setActiveTab] = useState("currentBids");
  const { isRefetching, error, currentBids, claimBids, refetch } =
    useNameBids();

  const wallet = use(WalletContext);
  const { session } = wallet;
  const bidder = session ? session.actor.toString() : "";
  const [formData, setFormData] = useState({
    newname: "",
    bid: "0",
  });

  const handleClick = async () => {
    wallet.submitTransaction({
      type: "bidname",
      account: {
        account: null,
        permission: "active",
      },
      actions: [
        {
          account: "eosio",
          name: "bidname",
          data: {
            bidder: bidder,
            newname: formData.newname,
            bid: `${tokenInputFormat(formData.bid)} ${config.token_symbol}`,
          },
        },
      ],
    });
  };

  if (error) {
    return (
      <>
        <p>{t("common.errorFetching")}</p>
      </>
    );
  }

  // if (isLoading) {
  //   return (
  //     <>
  //       <p>Loading...</p>
  //     </>
  //   );
  // }

  return (
    <>
      <Helmet>
        <title>{t("common.nameBids")}</title>
      </Helmet>
      <div className="cont_sec tab_sec block_detail">
        <h1 className="page-heading bids_heading">
          {t("common.nameBids")}
          <button
            type="button"
            aria-label={t("namebids.refreshBids")}
            aria-disabled={isRefetching}
            aria-busy={isRefetching}
            className="refresh_bids"
            onClick={() => !isRefetching && refetch()}
          >
            {isRefetching ? (
              t("namebids.refreshing")
            ) : (
              <>
                <Icon name="refresh" /> {t("common.refresh")}
              </>
            )}
          </button>
        </h1>

        <ul className="tabbbing">
          <li className={`${activeTab === "currentBids" ? "active" : ""}`}>
            <button
              type="button"
              onClick={() => {
                setActiveTab("currentBids");
              }}
            >
              {t("namebids.currentBids")}
            </button>
          </li>
          <li className={`${activeTab === "claimBids" ? "active" : ""}`}>
            <button
              type="button"
              onClick={() => {
                setActiveTab("claimBids");
              }}
            >
              {t("namebids.needToBeClaimed")}
            </button>
          </li>
        </ul>
        <div
          className={`tab no_scroll ${
            activeTab === "currentBids" ? "active" : null
          }`}
          id="currentBids"
        >
          {activeTab === "currentBids" ? (
            <>
              <div className="mid_sec name_bids">
                <div className="form_sec">
                  <div className="form_box permission_form active">
                    <form className="forms_type active">
                      <div className="field_row">
                        <div className="field_row_inner">
                          <div className="field_col">
                            <div className="field_row no-space">
                              <div className="field_col">
                                <label htmlFor="your-account-name">
                                  {t("namebids.yourAccountName")}
                                </label>
                                <input
                                  id="your-account-name"
                                  type="text"
                                  placeholder={t(
                                    "namebids.bidderLoginToWallet",
                                  )}
                                  disabled
                                  value={bidder}
                                />
                              </div>
                              <div className="field_col">
                                <label htmlFor="name-to-bid-on">
                                  {t("namebids.nameToBidOn")}
                                </label>
                                <input
                                  id="name-to-bid-on"
                                  type="text"
                                  placeholder={t("namebids.nameToBuy")}
                                  value={formData.newname}
                                  onChange={(event) =>
                                    setFormData({
                                      ...formData,
                                      newname: event.target.value,
                                    })
                                  }
                                />
                              </div>
                            </div>
                          </div>
                          <div className="field_col">
                            <div className="field_row no-space">
                              <div className="field_col">
                                <label htmlFor="amount-to-bid">
                                  {t("namebids.bidAmount", {
                                    symbol: config.token_symbol,
                                  })}
                                </label>
                                <input
                                  id="amount-to-bid"
                                  type="number"
                                  placeholder={t("namebids.bidAmountExample")}
                                  value={formData.bid}
                                  min={0}
                                  onChange={(event) =>
                                    setFormData({
                                      ...formData,
                                      bid: event.target.value,
                                    })
                                  }
                                />
                              </div>
                              <div className="field_col">
                                <input
                                  type="button"
                                  value={t("namebids.bid")}
                                  onClick={handleClick}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </form>
                  </div>
                </div>
              </div>

              <CurrentBids currentBids={currentBids} wrapped />
            </>
          ) : null}
        </div>
        <ScrollableTable
          label={t("namebids.needToBeClaimed")}
          className={`tab ${activeTab === "claimBids" ? "active" : null}`}
          id="claimBids"
        >
          {activeTab === "claimBids" ? (
            <ClaimBids claimBids={claimBids} paginated />
          ) : null}
        </ScrollableTable>
      </div>
    </>
  );
};

export default Namebids;
