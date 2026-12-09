import { Link, useLocation } from "react-router";
import Producers from "./producers";
import Transactions from "./transactions";
import Proxies from "./proxies";
import Richlist from "./richlist";
import Namebids from "./namebids";
import Multisigs from "./multisigs";
import config from "../../../../app/config";
import { getHomeTabFromHash } from "../../../../app/utilities/route-tabs";

const RecentActivity = ({ chainInfo }) => {
  const { hash, search } = useLocation();
  const activeTab = getHomeTabFromHash(hash);

  return (
    <>
      <div className="cont_sec tab_sec">
        <h2>Recent Activity</h2>
        <ul className="tabbbing">
          <li className={`${activeTab === "producers" ? "active" : ""}`}>
            <Link to={{ search, hash: "#producers" }}>Guilds</Link>
          </li>
          {config.network_type === "mainnet" ||
          config.network_type === "testnet" ? (
            <li className={`${activeTab === "transactions" ? "active" : ""}`}>
              <Link to={{ search, hash: "#transactions" }}>Transactions</Link>
            </li>
          ) : null}
          {config.network_type === "mainnet" ? (
            <li className={`${activeTab === "proxies" ? "active" : ""}`}>
              <Link to={{ search, hash: "#proxies" }}>Proxies</Link>
            </li>
          ) : null}

          {config.network_type === "mainnet" ||
          config.network_type === "testnet" ? (
            <li className={`${activeTab === "richlist" ? "active" : ""}`}>
              <Link to={{ search, hash: "#richlist" }}>Rich List</Link>
            </li>
          ) : null}

          <li className={`${activeTab === "namebids" ? "active" : ""}`}>
            <Link to={{ search, hash: "#namebids" }}>Name Bids</Link>
          </li>
          <li className={`${activeTab === "multisigs" ? "active" : ""}`}>
            <Link to={{ search, hash: "#multisigs" }}>Multisigs</Link>
          </li>
        </ul>
        <div
          className={`tab ${activeTab === "producers" ? "active" : ""}`}
          id="producers"
        >
          {activeTab === "producers" ? (
            <Producers chainInfo={chainInfo} />
          ) : null}
        </div>
        <div
          className={`tab ${activeTab === "transactions" ? "active" : ""}`}
          id="transactions"
        >
          {activeTab === "transactions" ? <Transactions /> : null}
        </div>
        <div
          className={`tab ${activeTab === "proxies" ? "active" : ""}`}
          id="proxies"
        >
          {activeTab === "proxies" ? <Proxies /> : null}
        </div>
        <div
          className={`tab ${activeTab === "richlist" ? "active" : ""}`}
          id="richlist"
        >
          {activeTab === "richlist" ? <Richlist /> : null}
        </div>
        <div
          className={`tab ${activeTab === "namebids" ? "active" : ""}`}
          id="namebids"
        >
          {activeTab === "namebids" ? <Namebids /> : null}
        </div>
        <div
          className={`tab ${activeTab === "multisigs" ? "active" : ""}`}
          id="multisigs"
        >
          {activeTab === "multisigs" ? <Multisigs /> : null}
        </div>
      </div>
    </>
  );
};

export default RecentActivity;
