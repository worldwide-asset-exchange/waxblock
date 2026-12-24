import {
  createSearchParams,
  Link,
  useLocation,
  useNavigate,
} from "react-router";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { getHeaderActiveMenu } from "../../app/utilities/route-tabs";
import { WalletContext } from "../../app/contexts/wallet-context";
import Search from "./search";
import ManageAccounts from "./manage-accounts";
import config from "../../app/config";
import NetworkSelector from "./network-selector";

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
    title: "Statistics",
    links: [
      { label: "Chain", to: "/chain" },
      { label: "Protocol Features", to: "/protocol-features" },
    ],
  },
  { title: "Validators", links: [{ label: "Vote", to: "/vote" }] },
  { title: "Accounts", links: [{ label: "Name Bids", to: "/namebids" }] },
  {
    title: "Misc",
    links: [{ label: "Tokens", to: "/tokens" }],
  },
];

const MoreMenu = ({ active }: { active: boolean }) => {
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
        More
      </button>
      <div className="sub_menu" id="more-links" hidden={!open}>
        <div className="sub_menu_inner">
          {moreMenuGroups.map(({ title, links }) => (
            <ul key={title}>
              <li>
                <h3>{title}</h3>
              </li>
              {links.map(({ label, to }) => (
                <li key={to}>
                  <Link to={to} onClick={() => setOpen(null)}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>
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
        Home
      </Link>
    </li>
    <li className={activeMenu === "account" ? "active" : ""}>
      <Link to={`/account/${actor ?? ""}`} onClick={onNavigate}>
        Account
      </Link>
    </li>
    <li className={activeMenu === "wallet" ? "active" : ""}>
      <Link to="/wallet" onClick={onNavigate}>
        Wallet
      </Link>
    </li>
    {drawer ? (
      moreMenuGroups.flatMap(({ links }) =>
        links.map(({ label, to }) => (
          <li key={to} className={currentPath === to ? "active" : ""}>
            <Link to={to} onClick={onNavigate}>
              {label}
            </Link>
          </li>
        )),
      )
    ) : (
      <MoreMenu active={activeMenu === "more" || activeMenu === "tokens"} />
    )}
    <li
      className={`mobile_settings ${activeMenu === "settings" ? "active" : ""}`}
    >
      <Link to="/settings" onClick={onNavigate}>
        Settings
      </Link>
    </li>
  </ul>
);

const Header = () => {
  const wallet = useContext(WalletContext);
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

    closeAtDesktopWidth();
    collapsedHeader.addEventListener("change", closeAtDesktopWidth);
    return () => {
      collapsedHeader.removeEventListener("change", closeAtDesktopWidth);
    };
  }, [closeMobileMenu]);

  const globalQueryParams = wallet?.globalQueryParams;
  useEffect(() => {
    if (config.network_type !== "localnet" || !globalQueryParams) return;

    const params = createSearchParams(location.search);
    const previousSearch = params.toString();
    for (const [key, value] of Object.entries(globalQueryParams)) {
      params.set(key, value);
    }
    if (params.toString() === previousSearch) return;

    void navigate(
      {
        pathname: location.pathname,
        search: params.toString(),
        hash: location.hash,
      },
      { replace: true, state: location.state },
    );
  }, [globalQueryParams, location, navigate]);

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
                      alt="WAXBlock home"
                    />
                  );
                case "testnet":
                  return (
                    <img
                      src="/common/images/wax-testnet-block-header-logo.png"
                      alt="WAXBlock home"
                    />
                  );
                case "localnet":
                  return (
                    <img
                      src="/common/images/wax-localnet-block-header-logo.png"
                      alt="WAXBlock home"
                    />
                  );
              }
            })()}
          </Link>
          <Link to="/" className="header_logo_mobile">
            <img src="/common/images/wax-mobile-icon.png" alt="WAXBlock home" />
          </Link>
          <nav className="desktop_header_nav" aria-label="Main">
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
            onClick={(event) => {
              if (event.target === event.currentTarget) closeMobileMenu();
            }}
          >
            <div className="mobile_nav_header">
              <h2 id="mobile-nav-title">Menu</h2>
              <button
                type="button"
                onClick={closeMobileMenu}
                aria-label="Close navigation"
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
              <h3>Network</h3>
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
              aria-label="Settings"
              title="Settings"
            >
              <img src="/common/images/settings-icon.svg" alt="" />
            </Link>
            {multisig.mode === true ? (
              <Link
                to="/wallet/msig"
                className="notifications multisig_indicator"
                aria-label="Open multisig transaction builder"
                title="Multisig mode is on"
              >
                <img
                  src="/common/images/multisig-icon.png"
                  alt=""
                  aria-hidden="true"
                />
              </Link>
            ) : null}
            <NetworkSelector className="network_selector_desktop" />
            <ManageAccounts />
          </div>
          <button
            type="button"
            className={`toggle_menu ${mobileMenuOpen ? "active" : ""}`}
            aria-label="Open navigation"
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
