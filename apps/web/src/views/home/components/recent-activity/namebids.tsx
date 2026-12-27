import { useState } from "react";
import { Link } from "react-router";

import { useNameBids } from "../../../../app/hooks/useNameBids";
import { Trans, useTranslation } from "../../../../app/i18n";
import ClaimBids from "../../../namebids/components/claimbids";
import CurrentBids from "../../../namebids/components/currentbids";

const Namebids = () => {
  const { t } = useTranslation();

  const [activeTab, setActiveTab] = useState("currentBids");
  const { error, currentBids, claimBids } = useNameBids();

  if (error) {
    return (
      <>
        <p>{t("common.errorFetching")}</p>
      </>
    );
  }

  return (
    <>
      <ul className="tabbbing">
        <li className={`${activeTab === "currentBids" ? "active" : ""}`}>
          <button
            type="button"
            onClick={() => {
              setActiveTab("currentBids");
            }}
          >
            {t("home.currentBids")}
          </button>
        </li>
        <li className={`${activeTab === "claimBids" ? "active" : ""}`}>
          <button
            type="button"
            onClick={() => {
              setActiveTab("claimBids");
            }}
          >
            {t("home.bidsToClaim")}
          </button>
        </li>
      </ul>
      <div
        className={`tab ${activeTab === "currentBids" ? "active" : null}`}
        id="currentBids"
      >
        {activeTab === "currentBids" ? (
          <>
            <p>
              <Trans
                i18nKey="home.bidHint"
                components={{
                  bidLink: (
                    <Link
                      to="/wallet/bidnames"
                      style={{ textDecoration: "underline" }}
                    />
                  ),
                }}
              />
            </p>
            <br />
            <br />
            <CurrentBids currentBids={currentBids} />
          </>
        ) : null}
      </div>
      <div
        className={`tab ${activeTab === "claimBids" ? "active" : null}`}
        id="claimBids"
      >
        {activeTab === "claimBids" ? <ClaimBids claimBids={claimBids} /> : null}
      </div>
    </>
  );
};

export default Namebids;
