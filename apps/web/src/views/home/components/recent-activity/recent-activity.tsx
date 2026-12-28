import { lazy, memo, Suspense, useEffect } from "react";
import { ErrorBoundary } from "react-error-boundary";
import Skeleton from "react-loading-skeleton";
import { Link, useLocation } from "react-router";

import ScrollableTable from "../../../../app/components/ui/ScrollableTable";
import ScrollableTabs from "../../../../app/components/ui/ScrollableTabs";
import config from "../../../../app/config";
import { useTranslation } from "../../../../app/i18n";
import { getHomeTabFromHash } from "../../../../app/utilities/route-tabs";
import Producers from "./producers";

const Namebids = lazy(() => import("./namebids"));
const ProxyTable = lazy(() => import("../../../../app/components/proxy-table"));
const Richlist = lazy(() => import("./richlist"));

const tabs = [
  {
    id: "guilds",
    label: "home.guilds" as const,
  },
  {
    id: "proxies",
    label: "common.proxies" as const,
    hidden: config.network_type !== "mainnet",
  },
  {
    id: "richlist",
    label: "home.richList" as const,
    hidden: config.network_type === "localnet",
  },
  {
    id: "namebids",
    label: "common.nameBids" as const,
  },
].filter((tab) => !tab.hidden);

const RecentActivity = memo(function RecentActivity({
  producer,
}: {
  producer?: string;
}) {
  const { t } = useTranslation();

  const location = useLocation();
  const { hash, search } = location;
  useEffect(() => {
    if (location.hash && getHomeTabFromHash(location.hash) === "guilds") {
      const heading = document.getElementById("home-rankings");
      if (heading?.closest("section")?.contains(document.activeElement)) return;
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView();
    }
  }, [location]);
  const active =
    tabs.find(({ id }) => id === getHomeTabFromHash(hash)) ?? tabs[0];

  return (
    <section className="cont_sec tab_sec" aria-labelledby="home-rankings">
      <h2 id="home-rankings" tabIndex={-1}>
        {active.id === "guilds" ? t("common.guildRankings") : t(active.label)}
      </h2>
      <ScrollableTabs label={t("home.recentActivity")} activeTab={active.id}>
        {tabs.map(({ id, label }) => (
          <Link
            key={id}
            to={{ search, hash: `#${id}` }}
            aria-current={active.id === id ? "page" : undefined}
          >
            {t(label)}
          </Link>
        ))}
      </ScrollableTabs>
      <ScrollableTable
        label={t(active.label)}
        className="tab active"
        id={active.id}
      >
        <ErrorBoundary
          resetKeys={[active.id]}
          fallback={
            <p role="alert">
              {t("home.couldNotLoad", { section: t(active.label) })}{" "}
              <button type="button" onClick={() => window.location.reload()}>
                {t("common.reloadPage")}
              </button>
            </p>
          }
        >
          <Suspense fallback={<Skeleton height={38} count={5} />}>
            {active.id === "guilds" && <Producers producer={producer} />}
            {active.id === "proxies" && <ProxyTable />}
            {active.id === "richlist" && <Richlist />}
            {active.id === "namebids" && <Namebids />}
          </Suspense>
        </ErrorBoundary>
      </ScrollableTable>
    </section>
  );
});

export default RecentActivity;
