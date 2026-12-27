import { lazy, Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";
import Skeleton from "react-loading-skeleton";
import { Outlet } from "react-router";

import ErrorFallback from "../app/components/error-fallback";
import WalletLoadAlert from "../app/components/wallet-load-alert";
import WalletTransactionAlert from "../app/components/wallet-transaction-alert";
import config from "../app/config";
import Footer from "./components/footer";
import Header from "./components/header";
import Modals from "./components/modals";

const LocalnetSettings = lazy(() => import("./components/localnet-settings"));

const DefaultLayout = () => {
  if (config.network_type === "localnet" && !config.chain_id) {
    return (
      <>
        <section id="layout" role="main">
          <div className="body_cont">
            <div className="wrapper">
              <Suspense fallback={<Skeleton height={38} count={4} />}>
                <LocalnetSettings />
              </Suspense>
            </div>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <section id="layout" role="main">
        <Header />
        <div className="body_cont">
          <div className="wrapper">
            <WalletLoadAlert />
            <ErrorBoundary FallbackComponent={ErrorFallback}>
              <Outlet />
            </ErrorBoundary>
          </div>
        </div>
        <Footer />
      </section>
      <Modals />
      <WalletTransactionAlert />
    </>
  );
};

export default DefaultLayout;
