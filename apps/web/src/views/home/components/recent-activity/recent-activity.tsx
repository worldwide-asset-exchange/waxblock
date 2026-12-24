import { memo } from "react";
import { Link, useLocation } from "react-router";

import ScrollableTabs from "../../../../app/components/ui/ScrollableTabs";
import config from "../../../../app/config";
import { getHomeTabFromHash } from "../../../../app/utilities/route-tabs";
import Multisigs from "./multisigs";
import Namebids from "./namebids";
import Producers from "./producers";
import Proxies from "./proxies";
import Richlist from "./richlist";
import Transactions from "./transactions";

const tabs = [
  { id: "producers", label: "Guilds" },
  {
    id: "transactions",
    label: "Transactions",
    hidden: config.network_type === "localnet",
  },
  {
    id: "proxies",
    label: "Proxies",
    hidden: config.network_type !== "mainnet",
  },
  {
    id: "richlist",
    label: "Rich List",
    hidden: config.network_type === "localnet",
  },
  { id: "namebids", label: "Name Bids" },
  { id: "multisigs", label: "Multisigs" },
].filter((tab) => !tab.hidden);

const RecentActivity = memo(function RecentActivity({
  producer,
}: {
  producer?: string;
}) {
  const { hash, search } = useLocation();
  const active =
    tabs.find(({ id }) => id === getHomeTabFromHash(hash)) ?? tabs[0];

  return (
    <section className="cont_sec tab_sec" aria-labelledby="home-rankings">
      <h2 id="home-rankings">
        {active.id === "producers" ? "Guild rankings" : active.label}
      </h2>
      <ScrollableTabs label="Recent activity" activeTab={active.id}>
        {tabs.map(({ id, label }) => (
          <Link
            key={id}
            to={{ search, hash: `#${id}` }}
            aria-current={active.id === id ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </ScrollableTabs>
      <div className="tab active" id={active.id}>
        {active.id === "producers" && <Producers producer={producer} />}
        {active.id === "transactions" && <Transactions />}
        {active.id === "proxies" && <Proxies />}
        {active.id === "richlist" && <Richlist />}
        {active.id === "namebids" && <Namebids />}
        {active.id === "multisigs" && <Multisigs />}
      </div>
    </section>
  );
});

export default RecentActivity;
