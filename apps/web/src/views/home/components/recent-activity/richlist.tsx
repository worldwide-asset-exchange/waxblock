import { useState } from "react";

import { useTranslation } from "../../../../app/i18n";
import TopHolders from "./richlist/topholders";
import TopRam from "./richlist/topram";
import TopStake from "./richlist/topstake";

const Richlist = () => {
  const { t } = useTranslation();

  const [activeTab, setActiveTab] = useState("topStake");

  return (
    <>
      <ul className="tabbbing">
        <li className={`${activeTab === "topStake" ? "active" : ""}`}>
          <button
            type="button"
            onClick={() => {
              setActiveTab("topStake");
            }}
          >
            {t("home.topStake")}
          </button>
        </li>
        <li className={`${activeTab === "topHolders" ? "active" : ""}`}>
          <button
            type="button"
            onClick={() => {
              setActiveTab("topHolders");
            }}
          >
            {t("home.topHolders")}
          </button>
        </li>
        <li className={`${activeTab === "topRam" ? "active" : ""}`}>
          <button
            type="button"
            onClick={() => {
              setActiveTab("topRam");
            }}
          >
            {t("home.topRam")}
          </button>
        </li>
      </ul>
      <div
        className={`tab ${activeTab === "topStake" ? "active" : null}`}
        id="topStake"
      >
        {activeTab === "topStake" ? <TopStake /> : null}
      </div>
      <div
        className={`tab ${activeTab === "topHolders" ? "active" : null}`}
        id="topHolders"
      >
        {activeTab === "topHolders" ? <TopHolders /> : null}
      </div>
      <div
        className={`tab ${activeTab === "topRam" ? "active" : null}`}
        id="topRam"
      >
        {activeTab === "topRam" ? <TopRam /> : null}
      </div>
    </>
  );
};

export default Richlist;
