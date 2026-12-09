import { Helmet } from "react-helmet-async";
import { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import Skeleton from "react-loading-skeleton";
import LatestActivity from "./components/latest-activity";
import RecentActivity from "./components/recent-activity";
import { SocketContext } from "../../app/contexts/socket-context";
import { SocketContextProvider } from "../../app/contexts/socket-provider";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import config from "../../app/config";

const Explorer = lazy(() => import("./components/explorer"));

const Home = () => {
  const socket = useContext(SocketContext);

  const [chainInfo, setChainInfo] = useState(null);
  const [statistics, setStatistics] = useState(null);
  const explorerRef = useRef<HTMLDivElement>(null);
  const [showExplorer, setShowExplorer] = useState(false);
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

  useEffect(() => {
    //////////No socket for localnet//////////
    if (config.network_type === "localnet") {
      const chainInfoInterval = setInterval(
        (function getInfo() {
          BlockchainApiManager.getInfo()
            .then((chainInfo) => {
              setChainInfo(chainInfo);
            })
            .catch((err) => console.log("getInfo error", err));

          return getInfo;
        })(),
        30000,
      );

      setStatistics({
        market_data: {
          current_price: {
            usd: 0,
          },
          market_cap: {
            usd: 0,
          },
          fully_diluted_valuation: {
            usd: 0,
          },
          price_change_percentage_24h: 0,
        },
      });

      return () => {
        clearInterval(chainInfoInterval);
      };
    }
    //////////No socket for localnet//////////

    if (!socket) return;

    socket.off("chainInfo").on("chainInfo", (chainInfo) => {
      setChainInfo(chainInfo);
    });

    socket.off("statistics").on("statistics", (statistics) => {
      setStatistics(statistics);
    });
  }, [socket, socket?.connected]);

  const explorerFallback = <Skeleton height={450} />;

  return (
    <>
      <Helmet>
        <title>The Official WAX Blockchain Explorer</title>
      </Helmet>

      <LatestActivity chainInfo={chainInfo} statistics={statistics} />
      {config.network_type === "mainnet" ||
      config.network_type === "testnet" ? (
        <div ref={explorerRef}>
          {showExplorer || !supportsIntersectionObserver ? (
            <Suspense fallback={explorerFallback}>
              <Explorer />
            </Suspense>
          ) : (
            explorerFallback
          )}
        </div>
      ) : null}
      <RecentActivity chainInfo={chainInfo} />
    </>
  );
};

const HomeWrapper = () => {
  return (
    <>
      <SocketContextProvider>
        <Home />
      </SocketContextProvider>
    </>
  );
};

export default HomeWrapper;
