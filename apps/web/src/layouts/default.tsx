import { ErrorBoundary } from "react-error-boundary";
import { Outlet } from "react-router";

import ErrorFallback from "../app/components/error-fallback";
import WalletLoadAlert from "../app/components/wallet-load-alert";
import WalletTransactionAlert from "../app/components/wallet-transaction-alert";
import config from "../app/config";
import Footer from "./components/footer";
import Header from "./components/header";
import LocalnetSettings from "./components/localnet-settings";
import Modals from "./components/modals";

const DefaultLayout = () => {
  if (config.network_type === "localnet" && !config.chain_id) {
    return (
      <>
        <section id="layout" role="main">
          <div className="body_cont">
            <div className="wrapper">
              <LocalnetSettings />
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
