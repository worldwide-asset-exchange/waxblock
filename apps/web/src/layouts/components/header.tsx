import {
  Activity,
  ArrowLeftRight,
  Blocks,
  BriefcaseBusiness,
  Calculator,
  ChevronDown,
  Coins,
  Gavel,
  Layers,
  ListChecks,
  Users,
  Vote,
  X,
} from "lucide-react";
import {
  lazy,
  Suspense,
  useCallback,
  use,
  useEffect,
  useRef,
  useState,
} from "react";
import { ErrorBoundary } from "react-error-boundary";
import {
  createSearchParams,
  Link,
  useLocation,
  useNavigate,
} from "react-router";

import config from "../../app/config";
import { WalletContext } from "../../app/contexts/wallet-context";
import { languages, translate, useTranslation } from "../../app/i18n";
import { getHeaderActiveMenu } from "../../app/utilities/route-tabs";

import "./more-menu.css";

import NetworkSelector from "./network-selector";
import Search from "./search";

const LanguageSelector = lazy(() => import("./language-selector"));
const ManageAccounts = lazy(() => import("./manage-accounts"));

type HeaderMenuProps = {
  activeMenu: string;
  actor?: string;
  currentPath: string;
  drawer?: boolean;
  onNavigate: () => void;
};

const collapsedHeaderQuery = "(max-width: 1200px)";

const moreMenuGroups = [
  {
    title: "navigation.explore",
    links: [
      {
        label: "common.transactions",
        to: "/transactions",
        icon: ArrowLeftRight,
        description: "navigation.transactionHint",
      },
      {
        label: "common.tokens",
        to: "/tokens",
        icon: Coins,
        description: "navigation.tokensHint",
      },
      {
        label: "common.nameBids",
        to: "/namebids",
        icon: Gavel,
        description: "navigation.bidsHint",
      },
    ],
  },
  {
    title: "navigation.analytics",
    links: [
      {
        label: "analytics.title",
        to: "/analytics",
        icon: Activity,
        description: "navigation.networkAnalyticsHint",
      },
      {
        label: "navigation.chain",
        to: "/chain",
        icon: Blocks,
        description: "navigation.chainHint",
      },
      {
        label: "home.guilds",
        to: "/#guilds",
        icon: Users,
        description: "navigation.guildsHint",
      },
    ],
  },
  {
    title: "navigation.tools",
    links: [
      {
        label: "portfolio.title",
        to: "/portfolio",
        icon: BriefcaseBusiness,
        description: "navigation.portfolioHint",
      },
      {
        label: "calculator.title",
        to: "/resources",
        icon: Calculator,
        description: "navigation.calculatorHint",
      },
    ],
  },
  {
    title: "navigation.governance",
    links: [
      {
        label: "navigation.msigExplorer",
        to: "/msig",
        icon: ListChecks,
        description: "navigation.msigHint",
      },
      {
        label: "common.vote",
        to: "/vote",
        icon: Vote,
        description: "navigation.voteHint",
      },
      {
        label: "common.protocolFeatures",
        to: "/protocol-features",
        icon: Layers,
        description: "navigation.protocolHint",
      },
    ],
  },
] as const;

function MoreLinks({
  links,
  onNavigate,
}: {
  links: (typeof moreMenuGroups)[number]["links"];
  onNavigate: () => void;
}) {
  const { t } = useTranslation();
  const { pathname, hash } = useLocation();
  return links.map(({ label, to, icon: Icon, description }) => {
    if (
      config.network_type === "localnet" &&
      (to === "/transactions" || to === "/analytics")
    )
      return null;
    const current =
      pathname === to ||
      pathname + hash === to ||
      pathname.startsWith(to + "/");
    return (
      <Link
        key={to}
        className="more-link"
        to={to}
        aria-current={current ? "page" : undefined}
        onClick={onNavigate}
      >
        <Icon aria-hidden="true" size={19} />
        <span>
          {t(label)}
          <small>{t(description)}</small>
        </span>
      </Link>
    );
  });
}

const MoreMenu = ({ active }: { active: boolean }) => {
  const { t } = useTranslation();

  const [open, setOpen] = useState<"hover" | "pinned" | null>(null);
  const menuRef = useRef<HTMLLIElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (menuRef.current?.contains(document.activeElement)) {
        triggerRef.current?.focus();
      }
      setOpen(null);
    };
    const breakpoint = window.matchMedia(collapsedHeaderQuery);
    const close = () => setOpen(null);
    breakpoint.addEventListener("change", close);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      breakpoint.removeEventListener("change", close);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <li
      className="more-trigger"
      ref={menuRef}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse" && !open) setOpen("hover");
      }}
      onPointerLeave={(event) => {
        if (
          open === "hover" &&
          !event.currentTarget.contains(document.activeElement)
        )
          setOpen(null);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className={active || open ? "expand_menu active" : "expand_menu"}
        aria-expanded={!!open}
        aria-controls="more-links"
        onClick={() => setOpen(open === "pinned" ? null : "pinned")}
      >
        {t("navigation.more")}
      </button>
      <div className="more-panel" id="more-links" hidden={!open}>
        {moreMenuGroups.map(({ title, links }) => (
          <section key={title}>
            <h3>{t(title)}</h3>
            <MoreLinks links={links} onNavigate={() => setOpen(null)} />
          </section>
        ))}
      </div>
    </li>
  );
};

const HeaderMenu = ({
  activeMenu,
  actor,
  currentPath,
  drawer = false,
  onNavigate,
}: HeaderMenuProps) => (
  <ul className="site_menu">
    <li className={activeMenu === "home" ? "active" : ""}>
      <Link to="/" onClick={onNavigate}>
        {translate("navigation.home")}
      </Link>
    </li>
    <li className={activeMenu === "account" ? "active" : ""}>
      <Link to={`/account/${actor ?? ""}`} onClick={onNavigate}>
        {translate("common.account")}
      </Link>
    </li>
    <li className={activeMenu === "wallet" ? "active" : ""}>
      <Link to="/wallet" onClick={onNavigate}>
        {translate("common.wallet")}
      </Link>
    </li>
    {drawer ? (
      moreMenuGroups.map(({ title, links }) => (
        <li key={title}>
          <details
            className="more-group"
            open={links.some(
              ({ to }) =>
                currentPath === to || currentPath.startsWith(to + "/"),
            )}
          >
            <summary>
              {translate(title)}
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <MoreLinks links={links} onNavigate={onNavigate} />
          </details>
        </li>
      ))
    ) : (
      <MoreMenu active={activeMenu === "more" || activeMenu === "tokens"} />
    )}
    <li
      className={`mobile_settings ${activeMenu === "settings" ? "active" : ""}`}
    >
      <Link to="/settings" onClick={onNavigate}>
        {translate("common.settings")}
      </Link>
    </li>
  </ul>
);

const Header = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDialogElement>(null);
  const location = useLocation();
  const activeMenu = getHeaderActiveMenu(location.pathname);

  const closeMobileMenu = useCallback(() => {
    mobileMenuRef.current?.close();
    setMobileMenuOpen(false);
  }, []);

  const openMobileMenu = () => {
    if (!mobileMenuRef.current?.open) {
      mobileMenuRef.current?.showModal();
    }
    setMobileMenuOpen(true);
  };

  useEffect(() => {
    const collapsedHeader = window.matchMedia(collapsedHeaderQuery);
    const closeAtDesktopWidth = () => {
      if (!collapsedHeader.matches) closeMobileMenu();
    };

    collapsedHeader.addEventListener("change", closeAtDesktopWidth);
    return () => {
      collapsedHeader.removeEventListener("change", closeAtDesktopWidth);
    };
  }, [closeMobileMenu]);

  const params = createSearchParams(location.search);
  const previousSearch = params.toString();
  if (config.network_type === "localnet" && wallet?.globalQueryParams) {
    for (const [key, value] of Object.entries(wallet.globalQueryParams))
      params.set(key, value);
  }
  const search = params.toString();
  useEffect(() => {
    if (search !== previousSearch)
      void navigate(
        { pathname: location.pathname, search, hash: location.hash },
        { replace: true, state: location.state },
      );
  }, [location, navigate, previousSearch, search]);

  if (!wallet) return null;
  const { session, multisig } = wallet;

  return (
    <>
      <header>
        <div className="wrapper">
          <Link to="/" className="header_logo">
            {(() => {
              switch (config.network_type) {
                case "mainnet":
                default:
                  return (
                    <img
                      src="/common/images/wax-block-header-logo.png"
                      alt={t("navigation.waxblockHome")}
                    />
                  );
                case "testnet":
                  return (
                    <img
                      src="/common/images/wax-testnet-block-header-logo.png"
                      alt={t("navigation.waxblockHome")}
                    />
                  );
                case "localnet":
                  return (
                    <img
                      src="/common/images/wax-localnet-block-header-logo.png"
                      alt={t("navigation.waxblockHome")}
                    />
                  );
              }
            })()}
          </Link>
          <Link to="/" className="header_logo_mobile">
            <img
              src="/common/images/wax-mobile-icon.png"
              alt={t("navigation.waxblockHome")}
            />
          </Link>
          <nav className="desktop_header_nav" aria-label={t("common.main")}>
            <HeaderMenu
              activeMenu={activeMenu}
              actor={session?.actor.toString()}
              currentPath={location.pathname}
              onNavigate={closeMobileMenu}
            />
          </nav>
          <dialog
            id="mobile-nav"
            ref={mobileMenuRef}
            className="mobile_nav_drawer"
            aria-labelledby="mobile-nav-title"
            onClose={() => {
              setMobileMenuOpen(false);
            }}
            closedby="any"
          >
            <div className="mobile_nav_header">
              <h2 id="mobile-nav-title">{t("navigation.menu")}</h2>
              <button
                type="button"
                onClick={closeMobileMenu}
                aria-label={t("navigation.closeNavigation")}
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <HeaderMenu
              activeMenu={activeMenu}
              actor={session?.actor.toString()}
              currentPath={location.pathname}
              drawer
              onNavigate={closeMobileMenu}
            />
            <div className="mobile_nav_network">
              <h3>{t("common.network")}</h3>
              <NetworkSelector
                id="network_selector_mobile"
                className="network_selector_mobile"
                portalContainer={mobileMenuRef}
                side="top"
              />
            </div>
          </dialog>
          <div className="header_actions">
            <Search />
            <Link
              to="/settings"
              className="notifications settings_link"
              aria-label={t("common.settings")}
              title={t("common.settings")}
            >
              <img src="/common/images/settings-icon.svg" alt="" />
            </Link>
            {multisig.mode === true ? (
              <Link
                to="/wallet/msig"
                className="notifications multisig_indicator"
                aria-label={t("navigation.openMultisigTransactionBuilder")}
                title={t("navigation.multisigModeIsOn")}
              >
                <img
                  src="/common/images/multisig-icon.png"
                  alt=""
                  aria-hidden="true"
                />
              </Link>
            ) : null}
            {Object.keys(languages).length > 1 && (
              <Suspense fallback={null}>
                <LanguageSelector />
              </Suspense>
            )}
            <NetworkSelector className="network_selector_desktop" />
            <WalletButton />
          </div>
          <button
            type="button"
            className={`toggle_menu ${mobileMenuOpen ? "active" : ""}`}
            aria-label={t("navigation.openNavigation")}
            aria-controls="mobile-nav"
            aria-expanded={mobileMenuOpen}
            onClick={openMobileMenu}
          >
            <span />
          </button>
        </div>
      </header>
    </>
  );
};

export default Header;

function WalletButton() {
  const { t } = useTranslation();
  const loginHadFocusRef = useRef(false);
  const {
    session,
    hasWalletHistory,
    restoringSession,
    showWalletConnectModal,
  } = use(WalletContext);

  if (!hasWalletHistory) {
    return (
      <div className="user_box">
        <button
          type="button"
          className="explore login"
          ref={(button) => () => {
            // Capture focus just before the lazy account menu replaces Login.
            loginHadFocusRef.current = document.activeElement === button;
          }}
          onClick={() => void showWalletConnectModal()}
        >
          {t("common.login")}
        </button>
      </div>
    );
  }

  return (
    <ErrorBoundary
      fallback={
        <div className="user_box">
          <button
            type="button"
            className="explore login"
            onClick={() => window.location.reload()}
          >
            {t("common.reloadPage")}
          </button>
        </div>
      }
    >
      <Suspense
        fallback={
          <div className="user_box">
            <button type="button" className="explore login" disabled>
              {restoringSession
                ? t("navigation.restoringWallet")
                : (session?.actor.toString() ?? t("common.login"))}
            </button>
          </div>
        }
      >
        <ManageAccounts loginHadFocusRef={loginHadFocusRef} />
      </Suspense>
    </ErrorBoundary>
  );
}
