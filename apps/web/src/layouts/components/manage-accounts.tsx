import { useQueryClient } from "@tanstack/react-query";
import type { SerializedSession } from "@wharfkit/session";
import {
  type RefObject,
  useCallback,
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import JdenticonModule from "react-jdenticon";
import { Link } from "react-router";

import Icon from "../../app/components/ui/Icon";
import Switch from "../../app/components/ui/Switch";
import config from "../../app/config";
import { WalletContext } from "../../app/contexts/wallet-context";
import { useTranslation } from "../../app/i18n";

const Jdenticon =
  typeof JdenticonModule === "function"
    ? JdenticonModule
    : JdenticonModule.default;

const ManageAccounts = ({
  loginHadFocusRef,
}: {
  loginHadFocusRef: RefObject<boolean>;
}) => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const {
    session,
    sessionKit,
    restoringSession,
    multisig,
    setMultisig,
    removeUser,
  } = wallet;

  const [sessions, setSessions] = useState<SerializedSession[]>([]);

  const loadSessions = useCallback(() => {
    void sessionKit
      ?.getSessions()
      .then(setSessions)
      .catch((error) =>
        console.error("Could not load saved wallet accounts:", error),
      );
  }, [sessionKit]);

  useEffect(() => {
    loadSessions();
  }, [session, loadSessions]);

  const [searchUser, setSearchUser] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountSearchOpen, setAccountSearchOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (loginHadFocusRef.current && document.activeElement === document.body)
      triggerRef.current?.focus({ preventScroll: true });
  }, [loginHadFocusRef]);

  useEffect(() => {
    if (!menuOpen) return;

    const closeMenu = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", closeMenu);
    return () => document.removeEventListener("mousedown", closeMenu);
  }, [menuOpen]);

  let walletIcon = session?.walletPlugin.metadata.logo?.light || "";
  if (walletIcon && walletIcon.slice(0, 4) !== "data") {
    walletIcon = `data:image/svg+xml;base64,${walletIcon}`;
  }

  return (
    <>
      <div
        ref={menuRef}
        onBlur={(event) => {
          if (
            event.relatedTarget &&
            !event.currentTarget.contains(event.relatedTarget)
          )
            setMenuOpen(false);
        }}
        onKeyDown={(event) => {
          if (menuOpen && event.key === "Escape") {
            setMenuOpen(false);
            triggerRef.current?.focus();
          }
        }}
        className={`user_box ${session ? "logged_in" : ""}`}
      >
        {session ? (
          <button
            type="button"
            ref={triggerRef}
            className="user"
            aria-expanded={menuOpen}
            aria-controls="account-menu"
            onClick={() => {
              setMenuOpen((open) => !open);
            }}
          >
            {/* <span
              style={{
                background:
                  "url(/common/images/user-icon.png) no-repeat center center",
              }}
            >
              {actor.substring(0, 2)}
            </span> */}
            <span style={{ margin: "-12px 0 0" }}>
              <Jdenticon size="25" value={session?.actor.toString()} />
            </span>
            {session?.actor.toString()}
          </button>
        ) : (
          <button
            type="button"
            ref={triggerRef}
            className="explore login"
            aria-expanded={sessions.length ? menuOpen : undefined}
            aria-controls={sessions.length ? "account-menu" : undefined}
            aria-disabled={restoringSession || undefined}
            onClick={() => {
              if (restoringSession) return;
              if (sessions.length) {
                setMenuOpen((open) => !open);
              } else {
                wallet.showWalletConnectModal();
              }
            }}
          >
            {restoringSession
              ? t("navigation.restoringWallet")
              : t("common.login")}
          </button>
        )}
        <div
          id="account-menu"
          className="user_detail"
          style={{ display: menuOpen ? "block" : undefined }}
        >
          <CurrentSession
            session={session}
            walletIcon={walletIcon}
            setMenuOpen={setMenuOpen}
            multisig={multisig}
            setMultisig={setMultisig}
          />
          <div className="acc_row">
            <span className="text">
              {t("navigation.accountCount", { count: sessions.length })}
            </span>
            <button
              type="button"
              className="search_btn"
              onClick={() => setAccountSearchOpen((open) => !open)}
              aria-label={t("navigation.searchAccounts")}
              aria-expanded={accountSearchOpen}
              aria-controls="loginSearch"
            />
          </div>
          <ul className="user_chain_row">
            {sessionKit?.walletPlugins.map((plugin) => (
              <li key={plugin.id}>
                <span className="chain_cnt">
                  {
                    sessions.filter(
                      (session) => session.walletPlugin.id === plugin.id,
                    ).length
                  }
                </span>
                <span className="chain_icon">
                  <img
                    src={plugin.metadata.logo?.light}
                    alt={plugin.metadata.name}
                  />
                </span>
              </li>
            ))}
          </ul>
          <div
            className="login_search_row"
            style={{ display: accountSearchOpen ? "block" : undefined }}
          >
            <input
              id="loginSearch"
              aria-label={t("navigation.searchAccounts")}
              type="text"
              placeholder={t("navigation.searchAccounts")}
              onChange={(e) => setSearchUser(e.target.value)}
            />
          </div>
          <SavedSessions
            sessions={sessions}
            searchUser={searchUser}
            sessionKit={sessionKit}
            wallet={wallet}
            setMenuOpen={setMenuOpen}
            removeUser={removeUser}
            setSessions={setSessions}
            loadSessions={loadSessions}
          />
          <div className="profile_btn_row">
            <button
              type="button"
              className="action_button"
              onClick={async () => {
                await wallet.showWalletConnectModal();
                loadSessions();
                setMenuOpen(false);
              }}
            >
              {t("navigation.addAccount")}
            </button>
            {session ? (
              <button
                type="button"
                className="action_button"
                onClick={() => {
                  wallet.logout();
                }}
              >
                {t("navigation.logOut")}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
};

export default ManageAccounts;

function CurrentSession({
  session,
  walletIcon,
  setMenuOpen,
  multisig,
  setMultisig,
}) {
  const { t } = useTranslation();

  return (
    <>
      {session ? (
        <>
          <div className="user_row">
            <figure>
              <Jdenticon size="100" value={session?.actor.toString()} />

              {/* <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width={100}
                    height={100}
                    viewBox="0 0 100 100"
                    preserveAspectRatio="xMidYMid meet"
                  >
                    <path
                      fill="#acdce3"
                      d="M32.5 18.5a7,7 0 1,1 14,0a7,7 0 1,1 -14,0M53.5 18.5a7,7 0 1,1 14,0a7,7 0 1,1 -14,0M53.5 81.5a7,7 0 1,1 14,0a7,7 0 1,1 -14,0M32.5 81.5a7,7 0 1,1 14,0a7,7 0 1,1 -14,0M11.5 39.5a7,7 0 1,1 14,0a7,7 0 1,1 -14,0M74.5 39.5a7,7 0 1,1 14,0a7,7 0 1,1 -14,0M74.5 60.5a7,7 0 1,1 14,0a7,7 0 1,1 -14,0M11.5 60.5a7,7 0 1,1 14,0a7,7 0 1,1 -14,0"
                    />
                    <path
                      fill="#59bac7"
                      d="M11.5 18.5a7,7 0 1,1 14,0a7,7 0 1,1 -14,0M74.5 18.5a7,7 0 1,1 14,0a7,7 0 1,1 -14,0M74.5 81.5a7,7 0 1,1 14,0a7,7 0 1,1 -14,0M11.5 81.5a7,7 0 1,1 14,0a7,7 0 1,1 -14,0M29 29L50 29L50 50L29 50ZM36 48L48 48L48 36L36 36ZM71 29L71 50L50 50L50 29ZM52 36L52 48L64 48L64 36ZM71 71L50 71L50 50L71 50ZM64 52L52 52L52 64L64 64ZM29 71L29 50L50 50L50 71ZM48 64L48 52L36 52L36 64Z"
                    />
                  </svg> */}
            </figure>
            <div className="user_desc">
              <h3>{session?.actor.toString()}</h3>
              <span className="acc_state">
                {session?.permission.toString()}
                <span className="acc_state_icon">
                  <img
                    src={walletIcon}
                    alt={session?.walletPlugin?.metadata?.name || ""}
                  />
                </span>
              </span>
              <Link
                to={`/account/${session?.actor.toString()}`}
                className="acc_btn"
                onClick={() => setMenuOpen(false)}
              >
                {t("navigation.viewAccount")}
              </Link>
            </div>
          </div>
          <div className="multisig_row">
            <span className="text">{t("navigation.multisigMode")}</span>
            <Switch
              className={`slide_btn ${multisig.mode ? "active" : ""}`}
              checked={multisig.mode}
              aria-label={t("navigation.multisigMode")}
              onCheckedChange={() => {
                setMultisig((multisig) => ({
                  ...multisig,
                  mode: multisig.mode ? false : true,
                  walletTransaction: null,
                }));
              }}
            />
          </div>
        </>
      ) : null}
    </>
  );
}

function SavedSessions({
  sessions,
  searchUser,
  sessionKit,
  wallet,
  setMenuOpen,
  removeUser,
  setSessions,
  loadSessions,
}) {
  const { t } = useTranslation();
  const client = useQueryClient();

  return (
    <div className="login_acc_row">
      <ul>
        {sessions
          .filter((session) => session.chain.toString() === config.chain_id)
          .sort((a, b) => a.actor.toString().localeCompare(b.actor.toString()))
          .filter((session) => session.actor.toString().includes(searchUser))
          .map((session: SerializedSession) => {
            const walletPlugin = sessionKit?.walletPlugins.find(
              (plugin) => plugin.id === session.walletPlugin.id,
            );

            const walletIcon =
              walletPlugin?.metadata.logo?.light ||
              walletPlugin?.metadata.logo?.dark ||
              null;

            return (
              <li
                key={`${session.walletPlugin.id}:${session.actor}@${session.permission}`}
              >
                <h3>
                  <span className="acc_icon">
                    <img
                      src={walletIcon}
                      alt={walletPlugin?.metadata?.name || ""}
                    />
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      wallet.switchUser(session);
                    }}
                    title={t("navigation.switchToTheAccount", {
                      actor: session.actor.toString(),
                    })}
                  >
                    {session.actor.toString()} ({session.permission.toString()})
                  </button>
                </h3>
                <div className="acc_actions">
                  <Link
                    to={`/account/${session.actor.toString()}`}
                    onClick={() => setMenuOpen(false)}
                    aria-label={t("navigation.openAccountPageFor", {
                      actor: session.actor.toString(),
                    })}
                    title={t("navigation.openAccountPageFor", {
                      actor: session.actor.toString(),
                    })}
                  >
                    <span className="action_icon">
                      <Icon name="right" />
                    </span>
                  </Link>
                  <button
                    type="button"
                    className="action_icon"
                    onClick={async () => {
                      await removeUser(session);
                      void client.invalidateQueries({
                        queryKey: ["wallet-session-names"],
                      });
                      setSessions((prevSessions) =>
                        prevSessions.filter(
                          (savedSession) =>
                            !(
                              savedSession.actor.toString() ===
                                session.actor.toString() &&
                              savedSession.permission.toString() ===
                                session.permission.toString() &&
                              savedSession.walletPlugin.id ===
                                session.walletPlugin.id &&
                              savedSession.chain.toString() ===
                                session.chain.toString()
                            ),
                        ),
                      );
                      loadSessions();
                    }}
                    aria-label={t("navigation.removeFromThisList", {
                      actor: session.actor.toString(),
                      permission: session.permission.toString(),
                    })}
                    title={t("navigation.removeAccountFromThisList", {
                      actor: session.actor.toString(),
                    })}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              </li>
            );
          })}
      </ul>
    </div>
  );
}
