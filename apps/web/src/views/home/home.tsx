import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";

import { SocketContextProvider } from "../../app/contexts/socket-provider";
import { useTranslation } from "../../app/i18n";
import Explorer from "./components/explorer";
import LatestActivity from "./components/latest-activity";
import RecentActivity from "./components/recent-activity";
import { useNetworkActivity } from "./use-network-activity";

import "./home.css";

const Home = () => {
  const { t } = useTranslation();

  const live = useNetworkActivity();
  const [snapshot, setSnapshot] = useState<typeof live | null>(null);
  const activity = snapshot ?? live;
  const explorerRef = useRef<HTMLDivElement>(null);
  const [showExplorer, setShowExplorer] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const supportsIntersectionObserver =
    typeof IntersectionObserver !== "undefined";

  useEffect(() => {
    const section = explorerRef.current;
    if (!section || !supportsIntersectionObserver) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShowExplorer(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px 0px" },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, [supportsIntersectionObserver]);

  return (
    <div className="wax-home">
      <Helmet>
        <title>{t("home.theOfficialWaxBlockchainExplorer")}</title>
      </Helmet>
      <LatestActivity
        activity={activity}
        paused={!!snapshot}
        onTogglePause={() => setSnapshot(snapshot ? null : live)}
      >
        {activity.connection !== "Local" && (
          <>
            <button
              type="button"
              className="home-toggle"
              aria-controls="home-charts"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {t("home.contractActivityAndNetworkTps")}
              {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>
            <div id="home-charts" ref={explorerRef}>
              <Explorer
                activity={activity}
                showChart={showExplorer || !supportsIntersectionObserver}
              />
            </div>
          </>
        )}
      </LatestActivity>
      <RecentActivity producer={activity.head?.head_block_producer} />
    </div>
  );
};

const HomeWrapper = () => (
  <SocketContextProvider>
    <Home />
  </SocketContextProvider>
);

export default HomeWrapper;
