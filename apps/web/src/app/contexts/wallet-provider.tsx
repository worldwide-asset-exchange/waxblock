import { useQuery } from "@tanstack/react-query";
import type { SessionKit, Session, SerializedSession } from "@wharfkit/session";
import React, { useCallback, useEffect, useState, useRef } from "react";
import { useLocation, useNavigate } from "react-router";

import config from "../config";
import { useRamMarket } from "../hooks/useRamMarket";
import { i18n, languages } from "../i18n";
import BlockchainApiManager from "../services/blockchainApiManager";
import { ensureHealthyEndpoint } from "../services/endpointHealth";
import FetchManager from "../services/fetchManager";
import { fetchWalletRpc } from "../services/wallet-rpc";
import {
  sendWalletTransaction,
  blocksSubmission,
} from "../services/wallet-transaction";
import type {
  TransactionAlert,
  WalletTransaction,
  TableRowsResponse,
  WalletAccount,
} from "../types/blockchain";
import { positivePrice } from "../utilities/account-prices";
import {
  NetworkEndpoints,
  resolveNetworkEndpoints,
  ENDPOINT_CHANGE_EVENT,
  endpointSettings,
} from "../utilities/network-endpoints";
import { WalletContext, type WalletContextType } from "./wallet-context";

const emptyWalletAccount: WalletAccount = {
  account: null,
  userres: null,
  delband: null,
  balances: null,
  accInfo: null,
};

const getChainId = () => {
  return (
    config.chain_id ||
    "1064487b3cd1a897ce03ae5b6a865651747e2e152090f99c1d19d44e01aea5a4"
  );
};

const applyEndpointsToConfig = (endpoints: NetworkEndpoints) => {
  if (config.network_type === "localnet") return;

  config.endpoints.default = endpoints.rpcEndpoint;
  config.endpoints.historyV2 = { [endpoints.historyV2Endpoint]: 100 };
  config.endpoints.lightapi = { [endpoints.lightApiEndpoint]: 100 };
  config.endpoints.nfts.atomicassets = endpoints.atomicEndpoint;
};

const applyRpcEndpoint = (
  rpcEndpoint: string,
  activeSession: Session | null,
  kit?: SessionKit,
) => {
  if (config.network_type === "localnet" || !rpcEndpoint) return;

  kit?.setEndpoint(getChainId(), rpcEndpoint);
  activeSession?.setEndpoint(rpcEndpoint);
};

const WalletContextProvider = ({ children }: { children: React.ReactNode }) => {
  const {
    session,
    setSession,
    sessionKit,
    walletLoadFailed,
    sessionKitRef,
    restoringSession,
    setRestoringSession,
    restorePromiseRef,
    loginPromiseRef,
    sessionVersionRef,
    initSessionKit,
    refresh,
    setRefresh,
  } = useSessionKit();
  // Keep the menu available after logout for any remaining saved accounts.
  const [hasWalletHistory, setHasWalletHistory] = useState(restoringSession);
  const [walletAccount, setWalletAccount] = useState(emptyWalletAccount);
  const {
    activeTransactionRef,
    transactionOriginRef,
    transactionAlert,
    setTransactionAlert,
    clearTransactionAlert,
    dismissTransactionAlert,
    setNotice,
  } = useTransactionAlert();
  const [multisig, setMultisig] = useState({
    mode: false,
    walletTransaction: null,
  });
  const [globalQueryParams, setGlobalQueryParams] = useState({});
  const [networkEndpoints, setNetworkEndpoints] = useState<NetworkEndpoints>(
    () => {
      const endpoints = resolveNetworkEndpoints();
      // Sync config.endpoints on init
      applyEndpointsToConfig(endpoints);
      return endpoints;
    },
  );

  const loadWalletAccount = useLoadWalletAccount(
    sessionVersionRef,
    setWalletAccount,
  );
  const activateSession = useCallback(
    (newSession: Session | null | undefined) => {
      sessionVersionRef.current++;
      clearTransactionAlert();
      const activeSession = newSession ?? null;
      setSession(activeSession);
      setWalletAccount(emptyWalletAccount);

      if (!activeSession) return;
      setHasWalletHistory(true);

      applyRpcEndpoint(
        config.endpoints.default,
        activeSession,
        sessionKitRef.current,
      );
      loadWalletAccount(activeSession);
    },
    [
      clearTransactionAlert,
      sessionVersionRef,
      setSession,
      sessionKitRef,
      loadWalletAccount,
    ],
  );

  const applyNetworkEndpoints = useCallback(
    (endpoints: NetworkEndpoints) => {
      applyEndpointsToConfig(endpoints);
      setNetworkEndpoints(endpoints);
      applyRpcEndpoint(endpoints.rpcEndpoint, session, sessionKitRef.current);
    },
    [sessionKitRef, session],
  );

  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const syncEndpoints = () =>
      applyNetworkEndpoints(resolveNetworkEndpoints());
    window.addEventListener(ENDPOINT_CHANGE_EVENT, syncEndpoints);
    return () =>
      window.removeEventListener(ENDPOINT_CHANGE_EVENT, syncEndpoints);
  }, [applyNetworkEndpoints]);

  useEffect(() => {
    if (config.network_type === "localnet") return;
    const controller = new AbortController();
    const checkSelected = () => {
      if (document.visibilityState === "hidden") return;
      for (const { key } of endpointSettings) {
        if (key === "ipfs") continue;
        void ensureHealthyEndpoint(key, controller.signal).catch(() => {});
      }
    };
    checkSelected();
    const interval = window.setInterval(checkSelected, 60000);
    window.addEventListener("online", checkSelected);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("online", checkSelected);
    };
  }, []);

  const restoreSessionOnMountRef = useRef(restoringSession);

  const restoreSavedSession = useCallback(() => {
    if (!restoreSessionOnMountRef.current) return restorePromiseRef.current;
    restoreSessionOnMountRef.current = false;

    const version = sessionVersionRef.current;
    restorePromiseRef.current = initSessionKit()
      .then(async (kit) => {
        const sessions = await kit.getSessions();
        const saved = sessions.find(
          (entry) => entry.default && String(entry.chain) === getChainId(),
        );
        if (saved && version === sessionVersionRef.current) {
          return kit.restore(saved);
        }
      })
      .then((restored) => {
        if (restored && version === sessionVersionRef.current) {
          activateSession(restored);
          return restored;
        }
      })
      .catch((error) => console.error("WharfKit restore error:", error))
      .finally(() => {
        restorePromiseRef.current = null;
        setRestoringSession(false);
      });
    return restorePromiseRef.current;
  }, [
    restorePromiseRef,
    sessionVersionRef,
    setRestoringSession,
    initSessionKit,
    activateSession,
  ]);

  useEffect(() => {
    void restoreSavedSession();
  }, [restoreSavedSession]);

  const login = useCallback(
    (autoConnect = false) => {
      loginPromiseRef.current ??= (async () => {
        if (await restoreSavedSession()) return;

        const kit = await initSessionKit();
        const restored = autoConnect ? await kit.restore() : undefined;
        const activeSession = restored ?? (await kit.login()).session;
        if (activeSession) activateSession(activeSession);
      })().finally(() => {
        loginPromiseRef.current = null;
      });
      return loginPromiseRef.current;
    },
    [loginPromiseRef, activateSession, initSessionKit, restoreSavedSession],
  );

  const logout = async () => {
    // Clear session and localStorage
    if (session) {
      try {
        if (sessionKit) {
          await sessionKit.logout();
        }
      } catch (error) {
        console.error("Error during logout:", error);
      }
    }
    activateSession(null);
  };

  const switchUser = async (selected: SerializedSession) => {
    await restoreSavedSession();
    const sessionKit = await initSessionKit();
    const response = await sessionKit.restore(selected);
    activateSession(response);
  };

  const removeUser = async (selected: SerializedSession) => {
    await restoreSavedSession();
    const sessionKit = await initSessionKit();
    const current = session;
    const restored = await sessionKit.restore(selected);
    await sessionKit.logout(restored);
    if (
      current &&
      `${current.actor.toString()}-${current.permission.toString()}` !==
        `${restored?.actor.toString()}-${restored?.permission.toString()}`
    ) {
      activateSession(undefined);
      await sessionKit.persistSession(current);
      activateSession(current);
    } else {
      activateSession(undefined);
    }
  };

  const showWalletConnectModal = useCallback(async () => {
    try {
      await login();
    } catch (error) {
      // User cancelled or error occurred - WharfKit handles its own UI
      console.error("Login cancelled or failed:", error);
    }
  }, [login]);

  const connectWallet = useCallback(
    async (provider: string, autoConnect = false) => {
      try {
        await login(autoConnect);
      } catch (error) {
        console.error("Connect wallet error:", error);
      }
    },
    [login],
  );

  const submitTransaction = useWalletTransactions({
    setTransactionAlert,
    setRefresh,
    session,
    loadWalletAccount,
    activeTransactionRef,
    transactionOriginRef,
    multisig,
    location,
    setMultisig,
    navigate,
    showWalletConnectModal,
  });
  const { ramPrice, tokenPrice, priceUnavailable, rammarket } =
    useWalletPrices();
  const wallet = {
    sessionKit,
    hasWalletHistory,
    restoringSession,
    walletLoadFailed,
    refresh: refresh,
    session: session,
    walletAccount: walletAccount,
    login: login,
    logout: logout,
    switchUser: switchUser,
    showWalletConnectModal: showWalletConnectModal,
    connectWallet: connectWallet,
    submitTransaction: submitTransaction,
    transactionPending: blocksSubmission(transactionAlert),
    dismissTransactionAlert,
    transactionAlert,
    setTransactionAlert: setNotice,
    multisig: multisig, //{ mode: false, walletTransaction: null }
    setMultisig: setMultisig,
    tokenPrice: priceUnavailable ? null : tokenPrice,
    globalQueryParams: globalQueryParams,
    setGlobalQueryParams: setGlobalQueryParams,
    removeUser: removeUser,
    rammarket: rammarket,
    ramPrice: ramPrice,
    networkEndpoints: networkEndpoints,
    setNetworkEndpoints: applyNetworkEndpoints,
  };

  return (
    <WalletContext value={wallet as WalletContextType}>
      {children}
    </WalletContext>
  );
};

export { WalletContextProvider };

function useSessionKit() {
  const uiRef = useRef<import("@wharfkit/web-ui").WebUI | null>(null);
  useEffect(() => {
    const updateLocale = (language: string) =>
      uiRef.current?.setLocale(language);
    i18n.on("languageChanged", updateLocale);
    return () => {
      i18n.off("languageChanged", updateLocale);
    };
  }, []);
  const [refresh, setRefresh] = useState(null);
  const [session, setSession] = useState<Session | null>(null);

  const [sessionKit, setSessionKit] = useState<SessionKit | null>(null);
  const [walletLoadFailed, setWalletLoadFailed] = useState(false);
  const sessionKitRef = useRef<SessionKit | null>(null);
  const [restoringSession, setRestoringSession] = useState(() => {
    try {
      // The default WharfKit BrowserLocalStorage adapter stores the account list here.
      const storedSessions = localStorage.getItem("wharf--sessions");
      return Boolean(storedSessions && storedSessions !== "[]");
    } catch {
      return false;
    }
  });
  const sessionKitPromiseRef = useRef<Promise<SessionKit> | null>(null);
  const restorePromiseRef = useRef<Promise<Session | void> | null>(null);
  const loginPromiseRef = useRef<Promise<void> | null>(null);
  const sessionVersionRef = useRef(0);
  const initSessionKit = useCallback(() => {
    sessionKitPromiseRef.current ??= (async () => {
      // Preload in parallel. The header handles import failures when it renders the menu.
      void import("../../layouts/components/manage-accounts").catch(() => {});
      const [{ SessionKit }, { WebUI }, cloudWallet, anchor, cleos] =
        await Promise.all([
          import("@wharfkit/session"),
          import("@wharfkit/web-ui"),
          config.wallets.includes("cloudwallet")
            ? import("@wharfkit/wallet-plugin-cloudwallet")
            : null,
          config.wallets.includes("anchor")
            ? import("@wharfkit/wallet-plugin-anchor")
            : null,
          config.wallets.includes("cleos")
            ? import("@wharfkit/wallet-plugin-cleos")
            : null,
        ]);
      const chain = {
        id: getChainId(),
        url: config.endpoints.default || "https://wax.greymass.com",
      };

      const walletPlugins = [];
      if (cloudWallet) {
        walletPlugins.push(new cloudWallet.WalletPluginCloudWallet());
      }
      if (anchor) {
        walletPlugins.push(new anchor.WalletPluginAnchor());
      }
      if (cleos) {
        walletPlugins.push(new cleos.WalletPluginCleos());
      }

      const appName = config.app_name || "waxblock.io";
      const ui = new WebUI({
        appName,
        // Keep WharfKit's own browser detection until WaxBlock offers a choice.
        locale: Object.keys(languages).length > 1 ? i18n.language : undefined,
        theme: "dark",
        appearance: {
          fontFamily: '"Open Sans", sans-serif',
          background: "#151536",
          surface: "#26264e",
          border: "#52527a",
          backdropColor: "#05051acc",
          text: "#fff",
          textSecondary: "#c6c3eb",
          accent: "#b5aaff",
          accentHover: "#c0b8ff",
          accentText: "#0c0c2d",
          success: "#72e7c2",
          error: "#ffaaa8",
        },
      });
      uiRef.current = ui;
      const kit = new SessionKit(
        {
          appName,
          chains: [chain],
          ui,
          walletPlugins,
        },
        { fetch: fetchWalletRpc },
      );

      sessionKitRef.current = kit;
      setWalletLoadFailed(false);
      setSessionKit(kit);
      return kit;
    })().catch((error) => {
      sessionKitPromiseRef.current = null;
      setWalletLoadFailed(true);
      throw error;
    });
    return sessionKitPromiseRef.current;
  }, []);
  return {
    session,
    setSession,
    sessionKit,
    walletLoadFailed,
    sessionKitRef,
    restoringSession,
    setRestoringSession,
    restorePromiseRef,
    loginPromiseRef,
    sessionVersionRef,
    initSessionKit,
    refresh,
    setRefresh,
  };
}

function useWalletTransactions({
  setTransactionAlert,
  setRefresh,
  session,
  loadWalletAccount,
  activeTransactionRef,
  transactionOriginRef,
  multisig,
  location,
  setMultisig,
  navigate,
  showWalletConnectModal,
}: Pick<
  WalletContextType,
  | "session"
  | "setTransactionAlert"
  | "multisig"
  | "setMultisig"
  | "showWalletConnectModal"
> & {
  activeTransactionRef: React.RefObject<AbortController | null>;
  transactionOriginRef: React.RefObject<HTMLElement | null>;
  setRefresh: (time: string) => void;
  location: ReturnType<typeof useLocation>;
  navigate: ReturnType<typeof useNavigate>;
  loadWalletAccount: (session: Session) => void;
}) {
  const submitTransaction = useCallback(
    async (walletTransaction: WalletTransaction) => {
      if (activeTransactionRef.current) return;
      if (multisig.mode === true && location.pathname !== "/wallet/msig") {
        walletTransaction.type = "msig";

        walletTransaction.actions.forEach(function (action) {
          action.authorization = [{ actor: "", permission: "" }];
        });

        setMultisig((multisig) => ({
          ...multisig,
          walletTransaction: Object.assign({}, walletTransaction),
        }));
        navigate("/wallet/msig");
        return;
      }

      if (!session) {
        // Trigger WharfKit login UI
        showWalletConnectModal();
        return;
      }

      const controller = new AbortController();
      transactionOriginRef.current =
        document.activeElement instanceof HTMLElement &&
        document.activeElement !== document.body
          ? document.activeElement
          : null;
      activeTransactionRef.current = controller;
      await sendWalletTransaction(
        session,
        walletTransaction,
        controller.signal,
        (alert) => {
          if (controller.signal.aborted) return;
          setTransactionAlert({ ...alert, walletTransaction });
          if (!blocksSubmission(alert)) activeTransactionRef.current = null;
          if (alert.stage === "confirmed" || alert.stage === "unknown") {
            setRefresh(new Date().toISOString());
            loadWalletAccount(session);
          }
        },
      );
    },
    [
      activeTransactionRef,
      transactionOriginRef,
      setMultisig,
      setRefresh,
      loadWalletAccount,
      setTransactionAlert,
      location,
      multisig,
      navigate,
      session,
      showWalletConnectModal,
    ],
  );
  return submitTransaction;
}

function useWalletPrices() {
  const { data: tokenPrice = null, isError: priceUnavailable } = useQuery({
    queryKey: [`token_price`],
    queryFn: async () => {
      if (config.network_type === "localnet") {
        return null;
      }

      const data = (await FetchManager.get("https://api.coingecko.com", {
        path: "/api/v3/simple/price?ids=WAX&vs_currencies=USD",
      })) as { wax?: { usd?: number } };

      return positivePrice(data?.wax?.usd) ?? null;
    },
    refetchInterval: 30 * 60 * 1000,
  });

  const { data: rammarket = null } = useRamMarket(config.endpoints.default);

  const ramRow = rammarket?.rows?.[0];
  const ramPrice = ramRow
    ? parseFloat(ramRow.quote?.balance ?? "0") /
      parseFloat(ramRow.base?.balance ?? "1")
    : 0;
  return { ramPrice, tokenPrice, priceUnavailable, rammarket };
}

function useLoadWalletAccount(
  sessionVersionRef: React.RefObject<number>,
  setWalletAccount: React.Dispatch<React.SetStateAction<WalletAccount>>,
) {
  const loadWalletAccount = useCallback(
    (activeSession: Session) => {
      if (config.network_type === "localnet" && !config.chain_id) return;

      const actor = activeSession.actor.toString();

      const version = sessionVersionRef.current;
      const update = (fields: Partial<WalletAccount>) => {
        if (version !== sessionVersionRef.current) return;
        setWalletAccount((previous) => ({ ...previous, ...fields }));
      };

      BlockchainApiManager.getAccount(actor).then(
        (account) => update({ account }),
        () => update({ account: null }),
      );
      for (const table of ["delband", "userres"] as const) {
        BlockchainApiManager.getTableRows({
          code: "eosio",
          scope: actor,
          table,
          limit: -1,
        }).then(
          (response: TableRowsResponse) =>
            update({
              [table]: Array.isArray(response?.rows) ? response : null,
            }),
          () => update({ [table]: null }),
        );
      }
      BlockchainApiManager.getBalances(actor).then(
        (response) => update({ balances: response?.balances ?? null }),
        () => update({ balances: null }),
      );
      BlockchainApiManager.getAccInfo(actor).then(
        (accInfo) => update({ accInfo: accInfo ?? null }),
        () => update({ accInfo: null }),
      );
    },
    [sessionVersionRef, setWalletAccount],
  );

  return loadWalletAccount;
}

function useTransactionAlert() {
  const activeTransactionRef = useRef<AbortController | null>(null);
  const transactionOriginRef = useRef<HTMLElement | null>(null);
  const [transactionAlert, setTransactionAlert] =
    useState<TransactionAlert>(null);
  const clearTransactionAlert = useCallback(() => {
    transactionOriginRef.current = null;
    activeTransactionRef.current?.abort();
    activeTransactionRef.current = null;
    setTransactionAlert(null);
  }, []);
  useEffect(() => () => activeTransactionRef.current?.abort(), []);

  // Form validation and route cleanup must not erase a transaction in progress.
  const setNotice = useCallback((notice: TransactionAlert) => {
    setTransactionAlert((current) =>
      blocksSubmission(current) || (!notice && current?.stage)
        ? current
        : notice,
    );
  }, []);
  const dismissTransactionAlert = () => {
    const origin =
      transactionAlert?.walletTransaction && transactionOriginRef.current;
    clearTransactionAlert();
    // Wait for the pending fieldset to be enabled before restoring focus.
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      origin?.focus();
      if (document.activeElement === document.body)
        document.getElementById("main-content")?.focus({ preventScroll: true });
    });
  };
  return {
    activeTransactionRef,
    transactionOriginRef,
    transactionAlert,
    setTransactionAlert,
    clearTransactionAlert,
    dismissTransactionAlert,
    setNotice,
  };
}
