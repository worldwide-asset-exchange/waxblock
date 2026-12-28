import { useState } from "react";

import ScrollableTable from "../../../../app/components/ui/ScrollableTable";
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
      <ScrollableTable
        label={t("home.topStake")}
        className={`tab ${activeTab === "topStake" ? "active" : null}`}
        id="topStake"
      >
        {activeTab === "topStake" ? <TopStake /> : null}
      </ScrollableTable>
      <ScrollableTable
        label={t("home.topHolders")}
        className={`tab ${activeTab === "topHolders" ? "active" : null}`}
        id="topHolders"
      >
        {activeTab === "topHolders" ? <TopHolders /> : null}
      </ScrollableTable>
      <ScrollableTable
        label={t("home.topRam")}
        className={`tab ${activeTab === "topRam" ? "active" : null}`}
        id="topRam"
      >
        {activeTab === "topRam" ? <TopRam /> : null}
      </ScrollableTable>
    </>
  );
};

export default Richlist;
