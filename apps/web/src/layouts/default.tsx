import { lazy, Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";
import Skeleton from "react-loading-skeleton";
import { Outlet } from "react-router";

import ErrorFallback from "../app/components/error-fallback";
import WalletLoadAlert from "../app/components/wallet-load-alert";
import WalletTransactionAlert from "../app/components/wallet-transaction-alert";
import config from "../app/config";
import { useTranslation } from "../app/i18n";
import Footer from "./components/footer";
import Header from "./components/header";
import Modals from "./components/modals";

const LocalnetSettings = lazy(() => import("./components/localnet-settings"));

const DefaultLayout = () => {
  const { t } = useTranslation();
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
      <div id="layout">
        <div className="skip-links">
          {(["main-content", "page-directory"] as const).map((id) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={(event) => {
                // The router uses fragments for tabs. Keep the active tab intact.
                event.preventDefault();
                const target = document.getElementById(id);
                target?.focus({ preventScroll: true });
                target?.scrollIntoView();
              }}
            >
              {id === "main-content"
                ? t("navigation.skipToContent")
                : t("navigation.skipToPages")}
            </a>
          ))}
        </div>
        <Header />
        <main id="main-content" tabIndex={-1} className="body_cont">
          <div className="wrapper">
            <WalletLoadAlert />
            <ErrorBoundary FallbackComponent={ErrorFallback}>
              <Outlet />
            </ErrorBoundary>
          </div>
        </main>
        <Footer />
      </div>
      <Modals />
      <WalletTransactionAlert />
    </>
  );
};

export default DefaultLayout;
