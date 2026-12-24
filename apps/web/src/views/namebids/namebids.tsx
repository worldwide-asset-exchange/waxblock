import { useState } from "react";
import { use } from "react";

import Icon from "../../app/components/ui/Icon";
import config from "../../app/config";
import { WalletContext } from "../../app/contexts/wallet-context";
import { useNameBids } from "../../app/hooks/useNameBids";
import { tokenInputFormat } from "../../app/utilities/format";
import ClaimBids from "./components/claimbids";
import CurrentBids from "./components/currentbids";

const Namebids = () => {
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
        <p>Error fetching</p>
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
      <div className="cont_sec tab_sec block_detail">
        <h2 className="bids_heading">
          Name Bids
          <button
            type="button"
            aria-label="Refresh bids"
            aria-disabled={isRefetching}
            aria-busy={isRefetching}
            className="refresh_bids"
            onClick={() => !isRefetching && refetch()}
          >
            {isRefetching ? (
              "Refreshing…"
            ) : (
              <>
                <Icon name="refresh" /> Refresh
              </>
            )}
          </button>
        </h2>

        <ul className="tabbbing">
          <li className={`${activeTab === "currentBids" ? "active" : ""}`}>
            <button
              type="button"
              onClick={() => {
                setActiveTab("currentBids");
              }}
            >
              Current Bids
            </button>
          </li>
          <li className={`${activeTab === "claimBids" ? "active" : ""}`}>
            <button
              type="button"
              onClick={() => {
                setActiveTab("claimBids");
              }}
            >
              Need to be Claimed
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
                                  Your Account Name
                                </label>
                                <input
                                  id="your-account-name"
                                  type="text"
                                  placeholder="Bidder - Login to wallet"
                                  disabled
                                  value={bidder}
                                />
                              </div>
                              <div className="field_col">
                                <label htmlFor="name-to-bid-on">
                                  Name to Bid On
                                </label>
                                <input
                                  id="name-to-bid-on"
                                  type="text"
                                  placeholder="Name to Buy"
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
                                  Amount to Bid (in {config.token_symbol})
                                </label>
                                <input
                                  id="amount-to-bid"
                                  type="number"
                                  placeholder="e.g. 10000"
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
                                  value="Bid"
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
        <div
          className={`tab ${activeTab === "claimBids" ? "active" : null}`}
          id="claimBids"
        >
          {activeTab === "claimBids" ? (
            <ClaimBids claimBids={claimBids} paginated />
          ) : null}
        </div>
      </div>
    </>
  );
};

export default Namebids;
