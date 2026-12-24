import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { use, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Helmet } from "react-helmet-async";
import Skeleton from "react-loading-skeleton";
import { Link, useLocation, useNavigate, useParams } from "react-router";

import ResourceUtilization from "../../app/components/resource-utilization";
import config from "../../app/config";
import { WalletContext } from "../../app/contexts/wallet-context";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import LocalnetManager from "../../app/services/localnetManager";
import { calculateBreakDown } from "../../app/utilities/account";
import { formatUsdBalance } from "../../app/utilities/account-prices";
import { fromNow } from "../../app/utilities/date";
import { tokenFormat } from "../../app/utilities/format";
import { getAccountTabFromHash } from "../../app/utilities/route-tabs";
import ContractAbi from "./components/contract-abi";
import ContractActions from "./components/contract-actions";
import ContractTables from "./components/contract-tables";
import DownloadTransfers from "./components/download-transfers";
import Keys from "./components/keys";
import NftAssets from "./components/nft-assets";
import Staked from "./components/staked";
import Tokens from "./components/tokens";
import Transactions from "./components/transactions";
import Votes from "./components/votes";

import "./account.css";

const compactQuery = "(max-width: 1027px)";
const subscribeToWidth = (notify: () => void) => {
  const query = window.matchMedia(compactQuery);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

const Account = () => {
  const compact = useSyncExternalStore(
    subscribeToWidth,
    () => window.matchMedia(compactQuery).matches,
    () => false,
  );
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const sectionPickerRef = useRef<HTMLButtonElement>(null);
  const closeSections = () => {
    setSectionsOpen(false);
    sectionPickerRef.current?.focus();
  };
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
  const supportsHistory =
    config.network_type === "mainnet" || config.network_type === "testnet";
  const tabs = [
    ["transactions", "Transactions"],
    ...(supportsHistory ? [["nft-assets", "NFT Assets"]] : []),
    ["tokens", "Tokens"],
    ["votes", "Votes"],
    ["keys", "Keys"],
    ["staked-from", "Staked"],
    ...(accountAbi?.abi
      ? [
          ["contract-tables", "Contract Tables"],
          ["contract-actions", "Contract Actions"],
          ["contract-abi", "Contract ABI"],
        ]
      : []),
  ];
  const breakdown = calculateBreakDown({ account, delband, userres });

  if (!accountName) {
    return (
      <>
        <div className="cont_sec acc_sec">
          {restoringSession ? (
            <p role="status">Restoring wallet session…</p>
          ) : (
            <p>Please login to view account.</p>
          )}
        </div>
      </>
    );
  }

  if (error) {
    return (
      <>
        <div className="acc_sec_wide">
          <div className="cont_sec acc_sec">
            <h2>Account Not Found</h2>
            <p>Cannot find Account {accountName}</p>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Helmet>
        <title>{accountName} | Account - WAX Explorer</title>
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
          compact={compact}
          sectionPickerRef={sectionPickerRef}
          sectionsOpen={sectionsOpen}
          setSectionsOpen={setSectionsOpen}
          tabs={tabs}
          activeTab={activeTab}
          supportsHistory={supportsHistory}
          accountName={accountName}
          closeSections={closeSections}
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
        <ContractPanels accountAbi={accountAbi} activeTab={activeTab} />
      </div>
    </>
  );
};

export default Account;

function StakeSummary({ account, breakdown }) {
  return (
    <div className="performance_box">
      <ul className="performance">
        <li>
          {account ? (
            tokenFormat(
              breakdown.cpuStakedSelf +
                breakdown.cpuStakedToOthers +
                breakdown.netStakedSelf +
                breakdown.netStakedToOthers,
              3,
            )
          ) : (
            <Skeleton />
          )}{" "}
          {config.token_symbol}
          <span>
            Total staked
            <small>
              CPU{" "}
              {tokenFormat(
                breakdown.cpuStakedSelf + breakdown.cpuStakedToOthers,
                0,
              )}{" "}
              / NET{" "}
              {tokenFormat(
                breakdown.netStakedSelf + breakdown.netStakedToOthers,
                0,
              )}
            </small>
          </span>
        </li>
        <li>
          {account ? (
            `${tokenFormat(breakdown.stakedByOthers, 3)} ${config.token_symbol}`
          ) : (
            <Skeleton />
          )}
          <span>Staked by others</span>
        </li>
        <li>
          {account ? (
            `${tokenFormat(breakdown.unstaking, 3)} ${config.token_symbol}`
          ) : (
            <Skeleton />
          )}
          <span>Refunding</span>
        </li>
      </ul>
    </div>
  );
}

function BalanceSummary({ account, breakdown, tokenPrice, compact }) {
  return (
    <div className="balance_box">
      <ul>
        <li>
          <div>
            <span className="name">
              {account ? (
                `${tokenFormat(breakdown.totalBalance, 3)} ${
                  config.token_symbol
                }`
              ) : (
                <Skeleton />
              )}
              <span className="sub_value">
                {account ? (
                  formatUsdBalance(breakdown.totalBalance, tokenPrice)
                ) : (
                  <Skeleton />
                )}
              </span>
            </span>
          </div>
          <div className="sub_text">
            {compact ? "Total balance" : `Total ${config.token_symbol} Balance`}
          </div>
        </li>
        <li>
          <div className="name">
            {account ? (
              `${tokenFormat(breakdown.liquidBalance, 3)} ${
                config.token_symbol
              }`
            ) : (
              <Skeleton />
            )}
            <span className="sub_value">
              {account ? (
                formatUsdBalance(breakdown.liquidBalance, tokenPrice)
              ) : (
                <Skeleton />
              )}
            </span>
          </div>
          <div className="sub_text">
            {compact ? "Available" : `Available ${config.token_symbol} Balance`}
          </div>
        </li>
      </ul>
    </div>
  );
}

function ContractPanels({ accountAbi, activeTab }) {
  return (
    <>
      {accountAbi && accountAbi.abi ? (
        <>
          <div
            className={`tab contract-tables ${
              activeTab === "contract-tables" ? "active" : null
            }`}
            //id="contract-tables"
          >
            {activeTab === "contract-tables" ? (
              <ContractTables accountAbi={accountAbi} />
            ) : null}
          </div>
          <div
            className={`tab contract-actions ${
              activeTab === "contract-actions" ? "active" : null
            }`}
            //id="contract-actions"
          >
            {activeTab === "contract-actions" ? (
              <ContractActions accountAbi={accountAbi} />
            ) : null}
          </div>

          <div
            className={`tab contract-abi ${
              activeTab === "contract-abi" ? "active" : null
            }`}
            //id="contract-abi"
          >
            {activeTab === "contract-abi" ? (
              <ContractAbi accountAbi={accountAbi} />
            ) : null}
          </div>
        </>
      ) : null}
    </>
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

  const { data: accountAbi } = useQuery({
    queryKey: [`accountAbi`, accountName],
    queryFn: () => BlockchainApiManager.getAbi(accountName),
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

function AccountOverview({
  account,
  creator,
  compact,
  breakdown,
  tokenPrice,
  resourcesOpen,
  setResourcesOpen,
}) {
  return (
    <div className="acc_sec_wide account-overview">
      <div className="cont_sec acc_sec">
        <h2>{account ? account.account_name : <Skeleton />}</h2>
        {account ? (
          <p>
            Created {fromNow(creator?.timestamp || account.created)}&nbsp;
            {creator?.creator && creator.creator !== "__self__" ? (
              <>
                by&nbsp;
                <Link
                  to={`/account/${creator.creator}`}
                  style={{ color: compact ? "#b8adff" : "#7D70F6" }}
                >
                  {creator.creator}
                </Link>
              </>
            ) : null}
          </p>
        ) : null}

        <div className="util_box">
          <div className="util_block">
            <BalanceSummary
              account={account}
              breakdown={breakdown}
              tokenPrice={tokenPrice}
              compact={compact}
            />
            {compact && (
              <button
                type="button"
                className="account-resources"
                aria-expanded={resourcesOpen}
                onClick={() => setResourcesOpen((open) => !open)}
              >
                Staking and resources{" "}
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
    </div>
  );
}

function AccountNavigation({
  compact,
  sectionPickerRef,
  sectionsOpen,
  setSectionsOpen,
  tabs,
  activeTab,
  supportsHistory,
  accountName,
  closeSections,
  location,
}) {
  return (
    <>
      <div className="activity-toolbar">
        <h2>
          {compact ? (
            <button
              type="button"
              ref={sectionPickerRef}
              aria-expanded={sectionsOpen}
              aria-controls="account-sections"
              onClick={() => setSectionsOpen((open) => !open)}
            >
              {tabs.find(
                ([tab]) => getAccountTabFromHash(tab) === activeTab,
              )?.[1] ?? "Account sections"}
              <ChevronDown size={18} aria-hidden="true" />
            </button>
          ) : (
            "Recent Activity"
          )}
        </h2>
        {supportsHistory && <DownloadTransfers account_name={accountName} />}
      </div>
      <nav
        id="account-sections"
        className="account-tabs"
        aria-label="Account sections"
        hidden={compact && !sectionsOpen}
        onKeyDown={(event) => {
          if (compact && event.key === "Escape") closeSections();
        }}
      >
        {tabs.map(([tab, label]) => (
          <Link
            key={tab}
            onClick={compact ? closeSections : undefined}
            to={{ search: location.search, hash: "#" + tab }}
            aria-current={
              activeTab === getAccountTabFromHash(tab) ? "page" : undefined
            }
          >
            {label}
          </Link>
        ))}
      </nav>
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
  return (
    <>
      <div
        className={`tab transactions no_scroll ${
          activeTab === "transactions" ? "active" : null
        }`}
        //id="transactions"
      >
        {activeTab === "transactions" ? (
          <Transactions
            key={accountName}
            balances={balances}
            compact={compact}
          />
        ) : null}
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
