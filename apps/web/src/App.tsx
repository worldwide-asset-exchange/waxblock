import { lazy, Suspense, type ComponentType } from "react";
import { Helmet } from "react-helmet-async";
import Skeleton from "react-loading-skeleton";
import { Routes, Route, useLocation, Navigate } from "react-router";

import ScrollToTop from "./app/components/scroll-to-top";
import { useTranslation } from "./app/i18n";

import "./App.css";

import config from "./app/config";
import DefaultLayout from "./layouts/default";
import Home from "./views/home";
import Settings from "./views/settings";
import Tokens from "./views/tokens";
import CreateAccount from "./views/wallet/create-account";
import Ram from "./views/wallet/ram/ram";
import Resources from "./views/wallet/resources";
import Utilities from "./views/wallet/utilities/utilities";
import WalletVote from "./views/wallet/vote/vote";

function lazyPage(load: () => Promise<{ default: ComponentType }>) {
  const Page = lazy(async () => {
    // Fetch the English fallback alongside the page, before its first render.
    const [page] = await Promise.all([
      load(),
      import("./app/i18n/route-messages"),
    ]);
    return page;
  });
  return function LazyPage() {
    const { t } = useTranslation();

    return (
      <Suspense
        fallback={
          <div role="status" aria-label={t("common.loadingPage")}>
            <Skeleton height={38} count={5} />
          </div>
        }
      >
        <Page />
      </Suspense>
    );
  };
}

const Account = lazyPage(() => import("./views/account/account"));
const Analytics = lazyPage(() => import("./views/analytics/analytics"));
const ApiHealth = lazyPage(() => import("./views/api-health/api-health"));
const Block = lazyPage(() => import("./views/block"));
const Chain = lazyPage(() => import("./views/chain"));
const Key = lazyPage(() => import("./views/key/key"));
const MsigDetail = lazyPage(() => import("./views/msig"));
const MsigExplorer = lazyPage(() => import("./views/msig/explorer"));
const Namebids = lazyPage(() => import("./views/namebids/namebids"));
const Nft = lazyPage(() => import("./views/nft"));
const Portfolio = lazyPage(() => import("./views/portfolio/portfolio"));
const ProtocolFeatures = lazyPage(() => import("./views/protocol-features"));
const ResourceCalculator = lazyPage(
  () => import("./views/resources/calculator"),
);
const Network = lazyPage(() => import("./views/settings/network"));
const TokensDetail = lazyPage(() => import("./views/tokens/detail"));
const TokensList = lazyPage(() => import("./views/tokens/list"));
const Transactions = lazyPage(
  () => import("./views/transactions/transactions"),
);
const Transaction = lazyPage(() => import("./views/transaction"));
const Wallet = lazyPage(() => import("./views/wallet"));
const Bidnames = lazyPage(() => import("./views/wallet/bidnames"));
const CreateAccountAdvanced = lazyPage(
  () => import("./views/wallet/create-account/advanced"),
);
const GbmRewards = lazyPage(() => import("./views/wallet/gbm-rewards"));
const Msig = lazyPage(() => import("./views/wallet/msig"));
const WalletOverview = lazyPage(() => import("./views/wallet/overview"));
const Advanced = lazyPage(() => import("./views/wallet/permissions/advanced"));
const Permissions = lazyPage(() => import("./views/wallet/permissions"));
const Basic = lazyPage(() => import("./views/wallet/permissions/basic"));
const LinkAuth = lazyPage(() => import("./views/wallet/permissions/link-auth"));
const PowerUp = lazyPage(() => import("./views/wallet/powerup"));
const Buy = lazyPage(() => import("./views/wallet/ram/buy"));
const Sell = lazyPage(() => import("./views/wallet/ram/sell"));
const Refund = lazyPage(() => import("./views/wallet/resources/refund"));
const Stake = lazyPage(() => import("./views/wallet/resources/stake"));
const Unstake = lazyPage(() => import("./views/wallet/resources/unstake"));
const Transfer = lazyPage(() => import("./views/wallet/transfer"));
const CancelDeferred = lazyPage(
  () => import("./views/wallet/utilities/cancel-deferred/cancel-deferred"),
);
const FormatKeys = lazyPage(
  () => import("./views/wallet/utilities/format-keys/format-keys"),
);
const Keys = lazyPage(() => import("./views/wallet/utilities/keys/keys"));
const UploadContract = lazyPage(
  () => import("./views/wallet/utilities/upload-contract/upload-contract"),
);
const WalletVoteProducers = lazyPage(
  () => import("./views/wallet/vote/producers"),
);
const WalletVoteProxies = lazyPage(() => import("./views/wallet/vote/proxies"));

function LegacyVoteRedirect() {
  const location = useLocation();
  const legacyVotePath = location.pathname.replace(/^\/vote/, "");

  return (
    <Navigate
      to={`/wallet/vote${legacyVotePath}${location.search}${location.hash}`}
      replace
    />
  );
}

function App() {
  const { t } = useTranslation();

  const location = useLocation();
  const homeRedirect =
    location.hash === "#multisigs"
      ? "/msig"
      : location.hash === "#transactions" && config.network_type !== "localnet"
        ? "/transactions"
        : null;
  return (
    <>
      <Helmet>
        <meta name="description" content={t("common.description")} />
        <title>{t("common.pageTitle")}</title>
      </Helmet>
      <ScrollToTop />
      <Routes location={location}>
        <Route path="/" element={<DefaultLayout />}>
          <Route
            index
            element={
              homeRedirect ? (
                <Navigate
                  replace
                  to={{ pathname: homeRedirect, search: location.search }}
                />
              ) : (
                <Home />
              )
            }
          />
          {config.network_type !== "localnet" && (
            <>
              <Route path="transactions" element={<Transactions />} />
              <Route path="analytics" element={<Analytics />} />
            </>
          )}
          <Route path="api-health" element={<ApiHealth />} />
          <Route path="block" element={<Block />} />
          <Route path="block/:id" element={<Block />} />
          <Route path="transaction" element={<Transaction />} />
          <Route path="transaction/:id" element={<Transaction />} />
          <Route path="key" element={<Key />} />
          <Route path="key/:key" element={<Key />} />
          {/* <Route path="account/:account" element={<Account />} /> */}
          <Route path="account">
            <Route index element={<Account />} />
            <Route path=":account" element={<Account />} />
          </Route>
          <Route path="wallet" element={<Wallet />}>
            <Route index element={<WalletOverview />} />
            <Route path="transfer" element={<Transfer />} />
            <Route path="resources" element={<Resources />}>
              <Route index element={<Stake />} />
              <Route path="stake" element={<Stake />} />
              <Route path="unstake" element={<Unstake />} />
              <Route path="refund" element={<Refund />} />
            </Route>
            <Route path="vote" element={<WalletVote />}>
              <Route index element={<WalletVoteProducers />} />
              <Route path="producers" element={<WalletVoteProducers />} />
              <Route path="proxies" element={<WalletVoteProxies />} />
            </Route>
            <Route path="ram" element={<Ram />}>
              <Route index element={<Buy />} />
              <Route path="buy" element={<Buy />} />
              <Route path="sell" element={<Sell />} />
            </Route>
            <Route path="permissions" element={<Permissions />}>
              <Route index element={<Basic />} />
              <Route path="basic" element={<Basic />} />
              <Route path="advanced" element={<Advanced />} />
              <Route path="link-auth" element={<LinkAuth />} />
            </Route>
            <Route path="msig" element={<Msig />} />
            <Route path="bidnames" element={<Bidnames />} />
            <Route path="gbm-rewards" element={<GbmRewards />} />
            <Route path="utilities" element={<Utilities />}>
              <Route index element={<Keys />} />
              <Route path="keys" element={<Keys />} />
              <Route path="cancel-deferred" element={<CancelDeferred />} />
              <Route path="format-keys" element={<FormatKeys />} />
              <Route path="upload-contract" element={<UploadContract />} />
            </Route>
            <Route path="create-account" element={<CreateAccount />}>
              <Route index element={<CreateAccountAdvanced />} />
              <Route path="advanced" element={<CreateAccountAdvanced />} />
            </Route>
            {config.network_type === "mainnet" ||
            config.network_type === "testnet" ? (
              <Route path="powerup" element={<PowerUp />} />
            ) : null}
          </Route>
          <Route path="nft" element={<Nft />} />
          <Route path="nft/:assetType/:assetId" element={<Nft />} />
          <Route path="portfolio" element={<Portfolio />} />
          <Route path="msig/:scope?" element={<MsigExplorer />} />
          <Route path="msig/:scope/:name" element={<MsigDetail />} />
          <Route path="tokens" element={<Tokens />}>
            <Route index element={<TokensList />} />
            <Route path=":key" element={<TokensDetail />} />
          </Route>
          <Route path="resources" element={<ResourceCalculator />} />
          <Route path="chain" element={<Chain />} />
          <Route path="protocol-features" element={<ProtocolFeatures />} />
          <Route path="vote/*" element={<LegacyVoteRedirect />} />
          <Route path="namebids" element={<Namebids />} />
          <Route path="settings" element={<Settings />}>
            <Route index element={<Network />} />
            <Route path="network" element={<Network />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </>
  );
}

export default App;
