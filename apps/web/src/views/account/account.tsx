import {
  lazy,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ChevronDown } from "lucide-react";
import ChartBoundary from "../../app/components/chart-boundary";
import Skeleton from "react-loading-skeleton";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { currencyFormat, tokenFormat } from "../../app/utilities/format";
import NftAssets from "./components/nft-assets";
import Transactions from "./components/transactions";
import { calculateBreakDown } from "../../app/utilities/account";
import { Helmet } from "react-helmet-async";
import { WalletContext } from "../../app/contexts/wallet-context";
import Tokens from "./components/tokens";
import ContractActions from "./components/contract-actions";
import ContractTables from "./components/contract-tables";
import ContractAbi from "./components/contract-abi";
import Keys from "./components/keys";
import Staked from "./components/staked";
import DownloadTransfers from "./components/download-transfers";
import config from "../../app/config";
import Votes from "./components/votes";
import LocalnetManager from "../../app/services/localnetManager";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import { fromNow } from "../../app/utilities/date";
import { getAccountTabFromHash } from "../../app/utilities/route-tabs";
import "./account.css";

const compactQuery = "(max-width: 1027px)";
const subscribeToWidth = (notify: () => void) => {
  const query = window.matchMedia(compactQuery);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

const ResourceUtilization = lazy(
  () => import("./components/resource-utilization"),
);

const Account = () => {
  const compact = useSyncExternalStore(
    subscribeToWidth,
    () => window.matchMedia(compactQuery).matches,
    () => false,
  );
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const sectionPicker = useRef<HTMLButtonElement>(null);
  const closeSections = () => {
    setSectionsOpen(false);
    sectionPicker.current?.focus();
  };
  const params = useParams();
  const accountName = params.account?.toLowerCase();
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = getAccountTabFromHash(location.hash);
  const wallet = useContext(WalletContext);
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
                          {account && tokenPrice >= 0 ? (
                            `$${currencyFormat(
                              breakdown.totalBalance * tokenPrice,
                            )}`
                          ) : (
                            <Skeleton />
                          )}
                        </span>
                      </span>
                    </div>
                    <div className="sub_text">
                      {compact
                        ? "Total balance"
                        : `Total ${config.token_symbol} Balance`}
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
                        {account && tokenPrice >= 0 ? (
                          `$${currencyFormat(
                            breakdown.liquidBalance * tokenPrice,
                          )}`
                        ) : (
                          <Skeleton />
                        )}
                      </span>
                    </div>
                    <div className="sub_text">
                      {compact
                        ? "Available"
                        : `Available ${config.token_symbol} Balance`}
                    </div>
                  </li>
                </ul>
              </div>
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
                              breakdown.cpuStakedSelf +
                                breakdown.cpuStakedToOthers,
                              0,
                            )}{" "}
                            / NET{" "}
                            {tokenFormat(
                              breakdown.netStakedSelf +
                                breakdown.netStakedToOthers,
                              0,
                            )}
                          </small>
                        </span>
                      </li>
                      <li>
                        {account ? (
                          `${tokenFormat(breakdown.stakedByOthers, 3)} ${
                            config.token_symbol
                          }`
                        ) : (
                          <Skeleton />
                        )}
                        <span>Staked by others</span>
                      </li>
                      <li>
                        {account ? (
                          `${tokenFormat(breakdown.unstaking, 3)} ${
                            config.token_symbol
                          }`
                        ) : (
                          <Skeleton />
                        )}
                        <span>Refunding</span>
                      </li>
                    </ul>
                  </div>
                  <ChartBoundary
                    loading={
                      <Skeleton containerClassName="util_chart" height={150} />
                    }
                  >
                    {account ? (
                      <ResourceUtilization account={account} />
                    ) : (
                      <Skeleton />
                    )}
                  </ChartBoundary>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="cont_sec tab_sec account-activity">
        <div className="activity-toolbar">
          <h2>
            {compact ? (
              <button
                type="button"
                ref={sectionPicker}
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
        <div
          className={`tab transactions no_scroll ${
            activeTab === "transactions" ? "active" : null
          }`}
          //id="transactions"
        >
          {activeTab === "transactions" ? (
            <Transactions balances={balances} compact={compact} />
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
          className={`tab listing keys ${
            activeTab === "keys" ? "active" : null
          }`}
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
      </div>
    </>
  );
};

export default Account;
