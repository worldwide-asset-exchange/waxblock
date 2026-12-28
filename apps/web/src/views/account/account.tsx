import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Plus } from "lucide-react";
import { use, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Helmet } from "react-helmet-async";
import Skeleton from "react-loading-skeleton";
import { Link, useLocation, useNavigate, useParams } from "react-router";

import ResourceUtilization from "../../app/components/resource-utilization";
import ScrollableTabs from "../../app/components/ui/ScrollableTabs";
import config from "../../app/config";
import { WalletContext } from "../../app/contexts/wallet-context";
import { useTranslation } from "../../app/i18n";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import LocalnetManager from "../../app/services/localnetManager";
import { calculateBreakDown } from "../../app/utilities/account";
import { formatUsdBalance } from "../../app/utilities/account-prices";
import { fromNow } from "../../app/utilities/date";
import { tokenFormat } from "../../app/utilities/format";
import { getAccountTabFromHash } from "../../app/utilities/route-tabs";
import { portfolioKey, usePortfolio } from "../portfolio/use-portfolio";
import { accountError } from "../wallet/use-wallet-form";
import AccountAnalytics from "./analytics/account-analytics";
import ContractExplorer from "./components/contract-explorer";
import Keys from "./components/keys";
import NftAssets from "./components/nft-assets";
import Staked from "./components/staked";
import Tokens from "./components/tokens";
import Transactions from "./components/transactions";
import Votes from "./components/votes";

import "./account.css";

const contractTabs = ["contract-tables", "contract-actions", "contract-abi"];

const compactQuery = "(max-width: 1027px)";
const subscribeToWidth = (notify: () => void) => {
  const query = window.matchMedia(compactQuery);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

const Account = () => {
  const { t } = useTranslation();

  const compact = useSyncExternalStore(
    subscribeToWidth,
    () => window.matchMedia(compactQuery).matches,
    () => false,
  );
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const params = useParams();
  const accountName = params.account?.toLowerCase();
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = getAccountTabFromHash(location.hash);
  const wallet = use(WalletContext);
  const { session, tokenPrice, restoringSession, showWalletConnectModal } =
    wallet;

  useEffect(() => {
    if (!accountName && !session && !restoringSession) {
      void showWalletConnectModal();
    } else if (!accountName && session) {
      navigate(`/account/${session.actor.toString()}`);
    } else if (params.account && params.account !== accountName) {
      navigate(`/account/${accountName}${location.search}${location.hash}`, {
        replace: true,
      });
    }
  }, [
    accountName,
    params.account,
    session,
    navigate,
    restoringSession,
    showWalletConnectModal,
    location.search,
    location.hash,
  ]);

  const {
    error,
    account,
    delband,
    userres,
    accountAbi,
    accInfo,
    balances,
    creator,
  } = useAccountData({ accountName });
  const supportsHistory = ["mainnet", "testnet"].includes(config.network_type);
  const contractTab = contractTabs.includes(activeTab);
  const tabs = [
    ["transactions", t("common.transactions")],
    ...(Object.keys(config.endpoints.historyV2).length
      ? [["analytics", t("account.analytics")]]
      : []),
    ...(supportsHistory
      ? [["nft-assets", compact ? t("account.nfts") : t("account.nftAssets")]]
      : []),
    ["tokens", t("common.tokens")],
    ["votes", t("account.votes")],
    ["keys", t("account.keys")],
    ["staked-from", t("account.staked")],
    ...(accountAbi.data?.abi || accountAbi.isError || contractTab
      ? [[contractTab ? activeTab : "contract-tables", t("common.contract")]]
      : []),
  ];
  const breakdown = calculateBreakDown({ account, delband, userres });

  if (!accountName) {
    return (
      <>
        <Helmet>
          <title>{t("common.account")}</title>
        </Helmet>
        <div className="cont_sec acc_sec">
          <h1 className="page-heading">{t("common.account")}</h1>
          {restoringSession ? (
            <p role="status">{t("account.restoringWalletSession")}</p>
          ) : (
            <p>{t("account.pleaseLoginToViewAccount")}</p>
          )}
        </div>
      </>
    );
  }

  if (error) {
    return (
      <>
        <Helmet>
          <title>{t("account.pageTitle", { account: accountName })}</title>
        </Helmet>
        <div className="acc_sec_wide">
          <div className="cont_sec acc_sec">
            <h1 className="page-heading">{t("account.accountNotFound")}</h1>
            <p>{t("account.accountMissing", { account: accountName })}</p>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Helmet>
        <title>{t("account.pageTitle", { account: accountName })}</title>
      </Helmet>

      <AccountOverview
        account={account}
        creator={creator}
        compact={compact}
        breakdown={breakdown}
        tokenPrice={tokenPrice}
        resourcesOpen={resourcesOpen}
        setResourcesOpen={setResourcesOpen}
      />
      <div className="cont_sec tab_sec account-activity">
        <AccountNavigation
          tabs={tabs}
          activeTab={activeTab}
          accountName={accountName}
          location={location}
        />
        <ActivityPanels
          activeTab={activeTab}
          accountName={accountName}
          balances={balances}
          compact={compact}
          account={account}
          accInfo={accInfo}
        />
        {activeTab === "analytics" && (
          <AccountAnalytics key={accountName} account={accountName} />
        )}
        {contractTab && (
          <ContractExplorer
            key={accountName + ":" + config.endpoints.default}
            account={accountName}
            query={accountAbi}
            activeTab={activeTab}
          />
        )}
      </div>
    </>
  );
};

export default Account;

function StakeSummary({ account, breakdown }) {
  const { t } = useTranslation();

  const cpu = breakdown.cpuStakedSelf + breakdown.cpuStakedToOthers;
  const net = breakdown.netStakedSelf + breakdown.netStakedToOthers;

  return (
    <dl className="account-stakes">
      {[
        {
          label: t("account.totalStaked"),
          amount: cpu + net,
          detail: `CPU ${tokenFormat(cpu, 0)} / NET ${tokenFormat(net, 0)}`,
        },
        {
          label: t("account.stakedByOthers"),
          amount: breakdown.stakedByOthers,
        },
        { label: t("account.refunding"), amount: breakdown.unstaking },
      ].map(({ label, amount, detail }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            {account ? (
              <bdi dir="ltr">
                {tokenFormat(amount, 3)} {config.token_symbol}
              </bdi>
            ) : (
              <Skeleton />
            )}
          </dd>
          {detail && account && <dd className="account-secondary">{detail}</dd>}
        </div>
      ))}
    </dl>
  );
}

function BalanceSummary({ account, breakdown, tokenPrice }) {
  const { t } = useTranslation();

  return (
    <dl className="account-balances">
      {[
        [t("common.totalBalance"), breakdown.totalBalance],
        [t("common.available"), breakdown.liquidBalance],
      ].map(([label, amount]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            {account ? (
              <bdi dir="ltr">
                {tokenFormat(amount, 3)} {config.token_symbol}
              </bdi>
            ) : (
              <Skeleton />
            )}
          </dd>
          <dd className="account-secondary">
            {account ? formatUsdBalance(amount, tokenPrice) : <Skeleton />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function useAccountData({ accountName }) {
  const { error, data: account } = useQuery({
    queryKey: [`account`, accountName],
    queryFn: () => BlockchainApiManager.getAccount(accountName),
  });

  const { data: delband } = useQuery({
    queryKey: [`delband`, accountName],

    queryFn: () =>
      BlockchainApiManager.getTableRows({
        code: "eosio",
        scope: accountName,
        table: "delband",
        limit: -1,
      }),
  });

  const { data: userres } = useQuery({
    queryKey: [`userres`, accountName],

    queryFn: () =>
      BlockchainApiManager.getTableRows({
        code: "eosio",
        scope: accountName,
        table: "userres",
        limit: -1,
      }),
  });

  const accountAbi = useQuery({
    queryKey: ["accountAbi", config.endpoints.default, accountName],
    enabled: Boolean(accountName),
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const result = await BlockchainApiManager.getAbi(accountName, signal);
      if (
        !result ||
        (result.account_name && result.account_name !== accountName) ||
        (result.abi != null &&
          (typeof result.abi !== "object" || Array.isArray(result.abi)))
      ) {
        throw new Error("Invalid contract ABI response");
      }
      return result;
    },
  });

  const { data: accInfo } = useQuery({
    queryKey: [`accInfo`, accountName],

    queryFn: () =>
      config.network_type === "localnet"
        ? null
        : BlockchainApiManager.getAccInfo(accountName),
  });

  const { data: balances } = useQuery({
    queryKey: [`balances`, accountName],

    queryFn: () =>
      config.network_type === "localnet"
        ? LocalnetManager.getBalances(accountName)
        : BlockchainApiManager.getBalances(accountName),
  });

  const { data: creator } = useQuery({
    queryKey: [`creator`, accountName],

    queryFn: () =>
      config.network_type === "localnet"
        ? null
        : BlockchainApiManager.getV2Creator(accountName),
  });
  return {
    error,
    account,
    delband,
    userres,
    accountAbi,
    accInfo,
    balances,
    creator,
  };
}

function PortfolioAction({ name }: { name: string }) {
  const { t } = useTranslation();
  const linkRef = useRef<HTMLAnchorElement>(null);
  const { accounts, add, storageError } = usePortfolio();
  const tracked = accounts.some((entry) => entry.name === name);
  if (tracked && !storageError) {
    return (
      <Link ref={linkRef} className="account-portfolio" to="/portfolio">
        <Check size={16} aria-hidden />
        {t("portfolio.viewPortfolio")}
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        className="account-portfolio"
        onClick={() => {
          add([name]);
          requestAnimationFrame(() => linkRef.current?.focus());
        }}
      >
        <Plus size={16} aria-hidden />
        {t("portfolio.addToPortfolio")}
      </button>
      {storageError && <span role="alert">{t("portfolio.saveError")}</span>}
    </>
  );
}

function AccountOverview({
  account,
  creator,
  compact,
  breakdown,
  tokenPrice,
  resourcesOpen,
  setResourcesOpen,
}) {
  const { t } = useTranslation();

  return (
    <div className="acc_sec_wide account-overview">
      <div className="cont_sec acc_sec">
        <div className="account-heading">
          <h1 className="page-heading">
            {account ? account.account_name : <Skeleton />}
          </h1>
          {account && !accountError(account.account_name) && (
            <PortfolioAction
              key={portfolioKey() + ":" + account.account_name}
              name={account.account_name}
            />
          )}
        </div>
        {account ? (
          <p>
            {t("account.created")}{" "}
            {fromNow(creator?.timestamp || account.created)}&nbsp;
            {creator?.creator && creator.creator !== "__self__" ? (
              <>
                {t("account.by")}&nbsp;
                <Link to={`/account/${creator.creator}`}>
                  {creator.creator}
                </Link>
              </>
            ) : null}
          </p>
        ) : null}

        <div className="account-totals">
          <BalanceSummary
            account={account}
            breakdown={breakdown}
            tokenPrice={tokenPrice}
          />
          {compact && (
            <button
              type="button"
              className="account-resources"
              aria-expanded={resourcesOpen}
              onClick={() => setResourcesOpen((open) => !open)}
            >
              {t("account.stakingAndResources")}{" "}
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          )}
          {(!compact || resourcesOpen) && (
            <>
              <StakeSummary account={account} breakdown={breakdown} />
              {account ? (
                <ResourceUtilization account={account} />
              ) : (
                <Skeleton containerClassName="util_chart" height={150} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function AccountNavigation({ tabs, activeTab, accountName, location }) {
  const { t } = useTranslation();

  return (
    <>
      <div className="activity-toolbar">
        {activeTab === "analytics" ? (
          <h2>{t("account.accountAnalytics")}</h2>
        ) : contractTabs.includes(activeTab) ? (
          <h2>
            {accountName}{" "}
            <span className="contract-title">/ {t("common.contract")}</span>
          </h2>
        ) : (
          <h2>{t("account.recentActivity")}</h2>
        )}
      </div>
      <ScrollableTabs
        id="account-sections"
        label={t("account.accountSections")}
        activeTab={activeTab}
      >
        {tabs.map(([tab, label]) => (
          <Link
            key={tab}
            to={{ search: location.search, hash: "#" + tab }}
            aria-current={
              activeTab === getAccountTabFromHash(tab) ? "page" : undefined
            }
          >
            {label}
          </Link>
        ))}
      </ScrollableTabs>
    </>
  );
}

function ActivityPanels({
  activeTab,
  accountName,
  balances,
  compact,
  account,
  accInfo,
}) {
  const { t } = useTranslation();

  return (
    <>
      <div
        className={`tab transactions no_scroll ${
          activeTab === "transactions" ? "active" : null
        }`}
        //id="transactions"
      >
        {activeTab === "transactions" &&
          (Object.keys(config.endpoints.historyV2).length > 0 ? (
            <Transactions
              key={accountName}
              balances={balances}
              compact={compact}
            />
          ) : (
            <p role="status">
              {t("account.transactionHistoryIsUnavailableOnThisNetwork")}
            </p>
          ))}
      </div>
      <div
        className={`tab nft-assets ${
          activeTab === "nft-assets" ? "active" : null
        }`}
        //id="nft-assets"
      >
        {activeTab === "nft-assets" ? <NftAssets key={accountName} /> : null}
      </div>
      <div
        className={`tab tokens ${activeTab === "tokens" ? "active" : null}`}
        //id="tokens"
      >
        {activeTab === "tokens" ? <Tokens balances={balances} /> : null}
      </div>
      <div
        className={`tab votes ${activeTab === "votes" ? "active" : null}`}
        //id="votes"
      >
        {activeTab === "votes" ? <Votes account={account} /> : null}
      </div>
      <div
        className={`tab listing keys ${activeTab === "keys" ? "active" : null}`}
        //id="keys"
        style={{ color: "#fff" }}
      >
        {activeTab === "keys" ? (
          <Keys account={account} accInfo={accInfo} />
        ) : null}
      </div>
      <div
        className={`tab staked ${activeTab === "staked" ? "active" : null}`}
        //id="staked"
      >
        {activeTab === "staked" ? (
          <Staked account={account} accInfo={accInfo} />
        ) : null}
      </div>
    </>
  );
}
