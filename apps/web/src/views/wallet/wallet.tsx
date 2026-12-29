import { ChevronDown, LayoutGrid, X } from "lucide-react";
import { use, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, Outlet, useLocation } from "react-router";

import config from "../../app/config";
import { WalletContext } from "../../app/contexts/wallet-context";
import { numberFormatter, translate, useTranslation } from "../../app/i18n";
import { getWalletActiveMenu } from "../../app/utilities/route-tabs";
import AccountSummary from "./components/account-summary";

const walletBalance = numberFormatter({
  minimumFractionDigits: config.token_precision,
  maximumFractionDigits: 18,
});

const walletNavItems = [
  {
    key: "wallet",
    label: "common.wallet" as const,
    to: "/wallet",
    className: "wallet-nav-wallet",
  },
  {
    key: "transfer",
    label: "wallet.transferTokens" as const,
    to: "/wallet/transfer",
    className: "wallet-nav-transfer",
  },
  {
    key: "powerup",
    label: "common.powerup" as const,
    to: "/wallet/powerup",
    className: "wallet-nav-powerup powerup",
    publicNetworkOnly: true,
  },
  {
    key: "resources",
    label: "wallet.manageCpuNet" as const,
    to: "/wallet/resources",
    className: "wallet-nav-resources",
  },
  {
    key: "ram",
    label: "wallet.buySellRam" as const,
    to: "/wallet/ram",
    className: "wallet-nav-ram",
  },
  {
    key: "gbm-rewards",
    label: "wallet.claimRewards" as const,
    to: "/wallet/gbm-rewards",
    className: "wallet-nav-rewards",
    publicNetworkOnly: true,
  },
  {
    key: "vote",
    label: "common.vote" as const,
    to: "/wallet/vote",
    className: "wallet-nav-vote",
  },
  {
    key: "create-account",
    label: "wallet.createAccount" as const,
    to: "/wallet/create-account",
    className: "wallet-nav-create",
  },
  {
    key: "permissions",
    label: "wallet.manageKeysAndPermissions" as const,
    to: "/wallet/permissions",
    className: "wallet-nav-permissions",
  },
  {
    key: "msig",
    label: "wallet.msig" as const,
    to: "/wallet/msig",
    className: "wallet-nav-msig",
  },
  {
    key: "bidnames",
    label: "common.nameBids" as const,
    to: "/wallet/bidnames",
    className: "wallet-nav-bidnames",
    publicNetworkOnly: true,
  },
  {
    key: "utilities",
    label: "wallet.utilities" as const,
    to: "/wallet/utilities",
    className: "wallet-nav-utilities",
  },
];

type WalletNavListProps = {
  items: typeof walletNavItems;
  activeMenu: string;
  onNavigate?: () => void;
};

const WalletNavList = ({
  items,
  activeMenu,
  onNavigate,
}: WalletNavListProps) => (
  <ul>
    {items.map((item) => (
      <li
        key={item.key}
        className={`${item.className} ${
          activeMenu === item.key ? "active" : ""
        }`}
      >
        <Link
          to={item.to}
          onClick={onNavigate}
          aria-current={activeMenu === item.key ? "page" : undefined}
        >
          {translate(item.label)}
        </Link>
      </li>
    ))}
  </ul>
);

function WalletSummary({ overview }: { overview: boolean }) {
  const { t } = useTranslation();

  const { session, walletAccount } = use(WalletContext);
  // Only the entry route sets the default. Navigation keeps the user's choice.
  const [expanded, setExpanded] = useState(() => overview);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const actor = session.actor.toString();
  const account = walletAccount.account;
  const current = account?.account_name === actor;
  const balance = walletAccount.balances?.find(
    (token) =>
      token.contract === "eosio.token" &&
      token.currency === config.token_symbol,
  );
  const available = current ? account.core_liquid_balance : undefined;

  const toggle = current && (
    <button
      ref={toggleRef}
      type="button"
      className="wallet-details-toggle"
      aria-label={t("wallet.accountDetails")}
      title={t("wallet.accountDetails")}
      aria-expanded={expanded}
      onClick={() => {
        setExpanded(!expanded);
        requestAnimationFrame(() =>
          toggleRef.current?.focus({ preventScroll: true }),
        );
      }}
    >
      <ChevronDown size={20} aria-hidden="true" />
    </button>
  );

  if (expanded && current) {
    return <AccountSummary overview={overview}>{toggle}</AccountSummary>;
  }

  const funds =
    available ||
    (balance?.amount != null && (!account || current)
      ? `${balance.amount} ${config.token_symbol}`
      : t("common.unavailable"));
  const formattedFunds = funds.replace(/^\d+(?:\.\d+)?(?= )/, (amount) =>
    walletBalance.format(amount as `${number}`),
  );

  return (
    <section className="wallet-context" aria-label={t("wallet.walletAccount")}>
      <div>
        {overview ? <h1>{actor}</h1> : <strong>{actor}</strong>}
        <span>WAX {config.network_type}</span>
      </div>
      <div>
        <span>{t("common.available")}</span>
        <strong>
          <bdi dir="ltr">{formattedFunds}</bdi>
        </strong>
      </div>
      {toggle}
    </section>
  );
}

const Wallet = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session, restoringSession } = wallet;
  const mobileNavRef = useRef<HTMLDialogElement>(null);

  const location = useLocation();
  const activeMenu = getWalletActiveMenu(location.pathname.replace(/\/+$/, ""));
  const showPublicNetworkItems =
    config.network_type === "mainnet" || config.network_type === "testnet";
  const visibleNavItems = walletNavItems.filter(
    (item) => !item.publicNetworkOnly || showPublicNetworkItems,
  );
  const activeNavItem =
    visibleNavItems.find((item) => item.key === activeMenu) ??
    visibleNavItems[0];
  const closeMobileNav = () => mobileNavRef.current?.close();

  if (!session || restoringSession) {
    return (
      <div className="mid_sec">
        <Helmet>
          <title>{t("wallet.walletWaxExplorer")}</title>
        </Helmet>
        <div className="form_sec full">
          <div className="form_box active">
            <h1 className="page-heading">{t("common.wallet")}</h1>
            {restoringSession ? (
              <p role="status">{t("wallet.restoringWalletSession")}</p>
            ) : (
              <>
                <p>{t("wallet.pleaseLogInToViewYourWallet")}</p>
                <input
                  type="button"
                  value={t("common.login")}
                  onClick={() => wallet.showWalletConnectModal()}
                />
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <WalletSummary overview={activeMenu === "wallet"} />
      <div className="mid_sec wallet_tools_layout">
        <nav
          className="side_menu wallet_menu_desktop"
          aria-label={t("wallet.walletNavigation")}
        >
          <WalletNavList items={visibleNavItems} activeMenu={activeMenu} />
        </nav>
        <button
          type="button"
          className="wallet_tools_trigger"
          aria-haspopup="dialog"
          onClick={() => mobileNavRef.current?.showModal()}
        >
          <LayoutGrid aria-hidden="true" />
          <strong>{t("wallet.walletTools")}</strong>
          <span>{t(activeNavItem.label)}</span>
          <ChevronDown aria-hidden="true" />
        </button>
        <dialog
          ref={mobileNavRef}
          className="side_menu wallet_tools_drawer"
          aria-labelledby="wallet-tools-title"
          closedby="any"
        >
          <div className="wallet_tools_sheet">
            <div className="wallet_tools_handle" aria-hidden="true" />
            <div className="wallet_tools_header">
              <h2 id="wallet-tools-title">{t("wallet.walletTools")}</h2>
              <button
                type="button"
                onClick={closeMobileNav}
                aria-label={t("wallet.closeWalletNavigation")}
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <nav aria-label={t("wallet.walletNavigation")}>
              <WalletNavList
                items={visibleNavItems}
                activeMenu={activeMenu}
                onNavigate={closeMobileNav}
              />
            </nav>
          </div>
        </dialog>
        <fieldset
          className="form_sec"
          key={session.actor.toString() + "@" + session.permission?.toString()}
          disabled={wallet.transactionPending}
          aria-busy={wallet.transactionPending}
          aria-label={t(activeNavItem.label)}
        >
          <Outlet />
        </fieldset>
      </div>
    </>
  );
};

export default Wallet;
