import React, { useCallback, useEffect, useState, useRef } from "react";
import { WalletContext, type WalletContextType } from "./wallet-context";
import BlockchainApiManager from "../services/blockchainApiManager";
import { useQuery } from "@tanstack/react-query";
import FetchManager from "../services/fetchManager";
import { getShortTrxId } from "../utilities/transaction";
import config from "../config";
import {
  NetworkEndpoints,
  resolveNetworkEndpoints,
  ENDPOINT_CHANGE_EVENT,
  endpointSettings,
} from "../utilities/network-endpoints";
import { ensureHealthyEndpoint } from "../services/endpointHealth";
import { fetchWalletRpc } from "../services/wallet-rpc";
import { useLocation, useNavigate } from "react-router";
import type { SessionKit, Session, SerializedSession } from "@wharfkit/session";
import type {
  ChainAction,
  RammarketTableResponse,
  TableRowsResponse,
  WalletAccount,
} from "../types/blockchain";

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
  const sessionKitPromise = useRef<Promise<SessionKit> | null>(null);
  const restorePromise = useRef<Promise<Session | void> | null>(null);
  const loginPromise = useRef<Promise<void> | null>(null);
  const sessionVersion = useRef(0);
  const initSessionKit = useCallback(() => {
    sessionKitPromise.current ??= (async () => {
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
      const kit = new SessionKit(
        {
          appName,
          chains: [chain],
          ui: new WebUI({ appName }),
          walletPlugins,
        },
        { fetch: fetchWalletRpc },
      );

      sessionKitRef.current = kit;
      setWalletLoadFailed(false);
      setSessionKit(kit);
      return kit;
    })().catch((error) => {
      sessionKitPromise.current = null;
      setWalletLoadFailed(true);
      throw error;
    });
    return sessionKitPromise.current;
  }, []);

  const [walletAccount, setWalletAccount] = useState({
    account: null,
    userres: null,
    delband: null,
    balances: [
      {
        contract: "eosio.token",
        decimals: config.token_precision,
        currency: config.token_symbol,
        amount: "0.00000000",
      },
    ],
    accInfo: null,
  });
  const [transactionAlert, setTransactionAlert] = useState(null);
  const [multisig, setMultisig] = useState({
    mode: false,
    walletTransaction: null,
  });
  const [globalQueryParams, setGlobalQueryParams] = useState({});
  const [networkEndpoints, _setNetworkEndpoints] = useState<NetworkEndpoints>(
    () => {
      const endpoints = resolveNetworkEndpoints();
      // Sync config.endpoints on init
      applyEndpointsToConfig(endpoints);
      return endpoints;
    },
  );

  const loadWalletAccount = useCallback((activeSession: Session) => {
    if (config.network_type === "localnet" && !config.chain_id) return;

    const actor = activeSession.actor.toString();

    BlockchainApiManager.getAccount(actor).then((account) => {
      setWalletAccount((walletAccount) => ({
        ...walletAccount,
        account: account,
      }));
    });

    BlockchainApiManager.getTableRows({
      code: "eosio",
      scope: actor,
      table: "delband",
      limit: -1,
    }).then((response: TableRowsResponse) => {
      setWalletAccount((walletAccount) => ({
        ...walletAccount,
        delband: response,
      }));
    });

    BlockchainApiManager.getTableRows({
      code: "eosio",
      scope: actor,
      table: "userres",
      limit: -1,
    }).then((response) => {
      setWalletAccount((walletAccount) => ({
        ...walletAccount,
        userres: response,
      }));
    });

    BlockchainApiManager.getBalances(actor).then(
      (response: { balances?: WalletAccount["balances"] }) => {
        const balances = response.balances || null;
        setWalletAccount((walletAccount) => ({
          ...walletAccount,
          balances: balances,
        }));
      },
    );

    BlockchainApiManager.getAccInfo(actor).then(
      (response: WalletAccount["accInfo"]) => {
        const accInfo = response || null;
        setWalletAccount((walletAccount) => ({
          ...walletAccount,
          accInfo: accInfo,
        }));
      },
    );
  }, []);

  const activateSession = useCallback(
    (newSession: Session | null | undefined) => {
      sessionVersion.current++;
      const activeSession = newSession ?? null;
      setSession(activeSession);

      if (!activeSession) return;

      applyRpcEndpoint(
        config.endpoints.default,
        activeSession,
        sessionKitRef.current,
      );
      loadWalletAccount(activeSession);
    },
    [loadWalletAccount],
  );

  const setNetworkEndpoints = useCallback(
    (endpoints: NetworkEndpoints) => {
      applyEndpointsToConfig(endpoints);
      _setNetworkEndpoints(endpoints);
      applyRpcEndpoint(endpoints.rpcEndpoint, session, sessionKitRef.current);
    },
    [session],
  );

  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const syncEndpoints = () => setNetworkEndpoints(resolveNetworkEndpoints());
    window.addEventListener(ENDPOINT_CHANGE_EVENT, syncEndpoints);
    return () =>
      window.removeEventListener(ENDPOINT_CHANGE_EVENT, syncEndpoints);
  }, [setNetworkEndpoints]);

  useEffect(() => {
    if (config.network_type === "localnet") return;
    const controller = new AbortController();
    const checkSelected = () => {
      if (document.visibilityState === "hidden") return;
      for (const { key } of endpointSettings) {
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

  const restoreSessionOnMount = useRef(restoringSession);

  const restoreSavedSession = useCallback(() => {
    if (!restoreSessionOnMount.current) return restorePromise.current;
    restoreSessionOnMount.current = false;

    const version = sessionVersion.current;
    restorePromise.current = initSessionKit()
      .then(async (kit) => {
        const sessions = await kit.getSessions();
        const saved = sessions.find(
          (entry) => entry.default && String(entry.chain) === getChainId(),
        );
        if (saved && version === sessionVersion.current) {
          return kit.restore(saved);
        }
      })
      .then((restored) => {
        if (restored && version === sessionVersion.current) {
          activateSession(restored);
          return restored;
        }
      })
      .catch((error) => console.error("WharfKit restore error:", error))
      .finally(() => {
        restorePromise.current = null;
        setRestoringSession(false);
      });
    return restorePromise.current;
  }, [initSessionKit, activateSession]);

  useEffect(() => {
    void restoreSavedSession();
  }, [restoreSavedSession]);

  const login = useCallback(
    (autoConnect = false) => {
      loginPromise.current ??= (async () => {
        if (await restoreSavedSession()) return;

        const kit = await initSessionKit();
        const restored = autoConnect ? await kit.restore() : undefined;
        const activeSession = restored ?? (await kit.login()).session;
        if (activeSession) activateSession(activeSession);
      })().finally(() => {
        loginPromise.current = null;
      });
      return loginPromise.current;
    },
    [activateSession, initSessionKit, restoreSavedSession],
  );

  const resetWalletAccount = () => {
    setWalletAccount({
      account: null,
      userres: null,
      delband: null,
      balances: [
        {
          contract: "eosio.token",
          decimals: config.token_precision,
          currency: config.token_symbol,
          amount: "0.00000000",
        },
      ],
      accInfo: null,
    });
  };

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
    resetWalletAccount();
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

  const transactionSuccess = useCallback(
    (tx, walletTransaction) => {
      let message = `<a href="/transaction/${tx.transaction_id}" target="_blank" rel="noopener noreferrer">Transaction success - ${getShortTrxId(tx.transaction_id)}...</a>`;

      //Show extra message for MSIG
      if (
        walletTransaction.actions &&
        walletTransaction.actions[0].account === "eosio.msig" &&
        walletTransaction.actions[0].name === "propose"
      ) {
        message +=
          "<br/>" +
          `<a href="/msig/${walletTransaction.actions[0].data.proposer}/${walletTransaction.actions[0].data.proposal_name}" target="_blank" rel="noopener noreferrer" style="text-decoration: underline;">Show MSIG - ${walletTransaction.actions[0].data.proposal_name}</a>`;
      }

      setTransactionAlert({
        type: "success",
        message: message,
        walletTransaction: walletTransaction,
      });
      setTimeout(() => {
        setRefresh(new Date().toISOString());
        if (session) {
          loadWalletAccount(session);
        }
      }, 1000);
    },
    [loadWalletAccount, session],
  );

  const transactionError = useCallback((error, walletTransaction) => {
    console.log("transactionError:", JSON.stringify(error));
    console.log(error);
    let message = "";
    try {
      error = JSON.parse(error);
    } catch {
      // do nothing
    }

    let errorV2: Record<string, unknown> = {};
    try {
      const errorStr = JSON.stringify(error);
      errorV2 = JSON.parse(errorStr);
    } catch {
      // do nothing
    }

    if (
      Array.isArray(errorV2.details) &&
      errorV2.details[0] &&
      typeof errorV2.details[0] === "object" &&
      errorV2.details[0] !== null &&
      "message" in errorV2.details[0]
    ) {
      message += "Transaction failed - " + String(errorV2.details[0].message);
    } else if (error.code === 500) {
      message = "Transaction failed ";
      message += "<br/>" + error.code + ": " + error.message;
      if (error.error.details[0]) {
        message += "<br/>" + error.error.details[0].message;
      }
    } else if (error.message) {
      message = "Transaction failed - " + error.message;
    } else {
      message =
        "Transaction failed - " +
        "An unknown error occurred. Please try again later.";
    }

    setTransactionAlert({
      type: "error",
      message: message,
      walletTransaction: walletTransaction,
    });
  }, []);

  const submitTransaction = useCallback(
    async (walletTransaction) => {
      //Rediect to  Msig Page if ON and doing any tx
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

      try {
        walletTransaction.account = {
          account: session.actor.toString(),
          permission: session.permission.toString(),
        };

        // Prepare actions with authorization
        const actions = walletTransaction.actions;
        const account = walletTransaction.account;

        const authorization = [
          {
            actor: account.account,
            permission: account.permission,
          },
        ];

        // Check if owner permission needed
        actions.forEach((action: ChainAction) => {
          if (
            action.name === "updateauth" &&
            action.data.permission === "owner"
          ) {
            authorization[0].permission = "owner";
          }
          action.authorization = action.authorization || authorization;
        });

        // Execute transaction
        const response = await session.transact({
          actions: actions.map((action: ChainAction) => ({
            account: action.account,
            name: action.name,
            authorization: action.authorization,
            data: action.data,
          })),
        });

        const apiResponse = response.response;

        const tx = {
          transaction_id: String(
            apiResponse?.transaction_id || apiResponse?.transaction?.id || "",
          ),
        };
        transactionSuccess(tx, walletTransaction);
      } catch (error) {
        transactionError(error, walletTransaction);
      }
    },
    [
      location,
      multisig,
      navigate,
      session,
      showWalletConnectModal,
      transactionError,
      transactionSuccess,
    ],
  );

  const { data: tokenPrice = null } = useQuery({
    queryKey: [`token_price`],
    queryFn: async () => {
      if (config.network_type === "localnet") {
        return 0;
      }

      const data = (await FetchManager.get("https://api.coingecko.com", {
        path: "/api/v3/simple/price?ids=WAX&vs_currencies=USD",
      })) as { wax?: { usd?: number } };

      return data.wax?.usd ?? 0;
    },
    refetchInterval: 30 * 60 * 1000,
  });

  const { data: rammarket = null } = useQuery<RammarketTableResponse>({
    queryKey: [`rammarket`],
    queryFn: () =>
      BlockchainApiManager.getTableRows({
        code: "eosio",
        scope: "eosio",
        table: "rammarket",
        lower_bound: "",
        upper_bound: "",
        limit: 1,
      }),
  });

  const ramRow = rammarket?.rows?.[0];
  const ramPrice = ramRow
    ? parseFloat(ramRow.quote?.balance ?? "0") /
      parseFloat(ramRow.base?.balance ?? "1")
    : 0;

  const wallet = {
    sessionKit,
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
    transactionAlert: transactionAlert,
    setTransactionAlert: setTransactionAlert,
    multisig: multisig, //{ mode: false, walletTransaction: null }
    setMultisig: setMultisig,
    tokenPrice: tokenPrice,
    globalQueryParams: globalQueryParams,
    setGlobalQueryParams: setGlobalQueryParams,
    removeUser: removeUser,
    rammarket: rammarket,
    ramPrice: ramPrice,
    networkEndpoints: networkEndpoints,
    setNetworkEndpoints: setNetworkEndpoints,
  };

  return (
    <WalletContext.Provider value={wallet as WalletContextType}>
      {children}
    </WalletContext.Provider>
  );
};

export { WalletContextProvider };
