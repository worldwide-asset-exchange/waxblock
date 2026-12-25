import { lazy, memo, Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";
import Skeleton from "react-loading-skeleton";
import { Link, useLocation } from "react-router";

import ScrollableTabs from "../../../../app/components/ui/ScrollableTabs";
import config from "../../../../app/config";
import { getHomeTabFromHash } from "../../../../app/utilities/route-tabs";
import Producers from "./producers";

const Multisigs = lazy(() => import("./multisigs"));
const Namebids = lazy(() => import("./namebids"));
const Proxies = lazy(() => import("./proxies"));
const Richlist = lazy(() => import("./richlist"));
const Transactions = lazy(() => import("./transactions"));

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
        <ErrorBoundary
          resetKeys={[active.id]}
          fallback={
            <p role="alert">
              Could not load {active.label}.{" "}
              <button type="button" onClick={() => window.location.reload()}>
                Reload page
              </button>
            </p>
          }
        >
          <Suspense fallback={<Skeleton height={38} count={5} />}>
            {active.id === "producers" && <Producers producer={producer} />}
            {active.id === "transactions" && <Transactions />}
            {active.id === "proxies" && <Proxies />}
            {active.id === "richlist" && <Richlist />}
            {active.id === "namebids" && <Namebids />}
            {active.id === "multisigs" && <Multisigs />}
          </Suspense>
        </ErrorBoundary>
      </div>
    </section>
  );
});

export default RecentActivity;
