// @vitest-environment happy-dom
import { act, use } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Link } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import Wallet from "../../views/wallet/wallet";
import WalletLoadAlert from "../components/wallet-load-alert";
import WalletTransactionAlert from "../components/wallet-transaction-alert";
import config from "../config";
import { i18n } from "../i18n";
import { ensureHealthyEndpoint } from "../services/endpointHealth";
import { normalizeV2Transaction } from "../services/historyAdapters";
import { WalletContext } from "./wallet-context";
import { WalletContextProvider } from "./wallet-provider";

const kit = vi.hoisted(() => ({
  initialize: vi.fn(),
  setLocale: vi.fn(),
  getSessions: vi.fn(),
  login: vi.fn(),
  restore: vi.fn(),
  logout: vi.fn(),
  getAccount: vi.fn(async () => null),
  getTransaction:
    vi.fn<
      typeof import("../services/blockchainApiManager").default.getTransaction
    >(),
  getInfo: vi.fn(),
  getBlock: vi.fn(),
  broadcast: vi.fn(),
}));

vi.mock("../config", async () => import("../config_mainnet"));
vi.mock("@wharfkit/session", () => ({
  SessionKit: class {
    constructor() {
      kit.initialize();
    }
    setEndpoint = vi.fn();
    getSessions = kit.getSessions;
    login = kit.login;
    restore = kit.restore;
    logout = kit.logout;
  },
}));
vi.mock("@wharfkit/web-ui", () => ({
  WebUI: class {
    setLocale = kit.setLocale;
  },
}));
vi.mock("@wharfkit/wallet-plugin-cloudwallet", () => ({
  WalletPluginCloudWallet: class {},
}));
vi.mock("@wharfkit/wallet-plugin-anchor", () => ({
  WalletPluginAnchor: class {},
}));
vi.mock("@wharfkit/wallet-plugin-cleos", () => ({
  WalletPluginCleos: class {},
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: null }) }));
vi.mock("../services/blockchainApiManager", () => ({
  default: {
    getAccount: kit.getAccount,
    getTransaction: kit.getTransaction,
    getInfo: kit.getInfo,
    getBlock: kit.getBlock,
    getBalances: async () => ({}),
    getTableRows: async () => ({}),
    getAccInfo: async () => null,
  },
}));
vi.mock("../services/endpointHealth", () => ({
  ensureHealthyEndpoint: vi.fn(async () => undefined),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.clearAllMocks();
  kit.getTransaction.mockReset();
  kit.getInfo.mockReset();
  kit.getBlock.mockReset();
  kit.broadcast.mockReset().mockResolvedValue({ transaction_id: id });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function WalletLogin() {
  const wallet = use(WalletContext);
  return (
    <button type="button" onClick={() => wallet.showWalletConnectModal()}>
      Login
    </button>
  );
}

const mountWallet = (showWalletPage = false) =>
  act(async () => {
    root.render(
      <MemoryRouter>
        <WalletContextProvider>
          <WalletLoadAlert />
          <WalletLogin />
          {showWalletPage ? <Wallet /> : null}
        </WalletContextProvider>
      </MemoryRouter>,
    );
  });

test("checks active services without probing IPFS on startup, timer or reconnect", async () => {
  vi.useFakeTimers();
  await mountWallet();
  await advance(60000);
  window.dispatchEvent(new Event("online"));
  const checks = vi
    .mocked(ensureHealthyEndpoint)
    .mock.calls.map(([kind]) => kind);
  expect(checks.filter((kind) => kind === "rpc")).toHaveLength(3);
  expect(checks).not.toContain("ipfs");
});

test("initializes WharfKit on login and reuses the kit", async () => {
  kit.login.mockResolvedValue({ session: null });
  await mountWallet();
  expect(kit.initialize).not.toHaveBeenCalled();

  await act(async () => {
    container.querySelector("button").click();
    await vi.waitFor(() => expect(kit.login).toHaveBeenCalledTimes(1));
  });
  await act(async () => container.querySelector("button").click());

  await act(async () => {
    await i18n.changeLanguage("tr");
  });
  expect(kit.setLocale).toHaveBeenCalledWith("tr");
  await act(async () => {
    await i18n.changeLanguage("en");
  });
  expect(kit.login).toHaveBeenCalledTimes(2);
  expect(kit.initialize).toHaveBeenCalledTimes(1);
});

test("shares one login while wallet modules load or a login is pending", async () => {
  let finishLogin: () => void;
  kit.login.mockImplementation(
    () =>
      new Promise((resolve) => {
        finishLogin = () => resolve({ session: null });
      }),
  );
  await mountWallet();
  const button = container.querySelector("button");
  await act(async () => {
    button.click();
    button.click();
    await vi.waitFor(() => expect(kit.login).toHaveBeenCalled());
  });
  await act(async () => button.click());
  expect(kit.login).toHaveBeenCalledTimes(1);
  await act(async () => finishLogin());
});

test("initializes WharfKit to restore a wallet saved by its storage adapter", async () => {
  const { BrowserLocalStorage } =
    await vi.importActual<typeof import("@wharfkit/session")>(
      "@wharfkit/session",
    );
  const saved = { default: true, chain: config.chain_id };
  await new BrowserLocalStorage().write("sessions", JSON.stringify([saved]));
  kit.getSessions.mockResolvedValue([saved]);
  kit.restore.mockResolvedValue(undefined);

  await mountWallet();
  await act(async () => {
    await vi.waitFor(() => expect(kit.restore).toHaveBeenCalledWith(saved));
  });

  expect(kit.initialize).toHaveBeenCalledTimes(1);
  expect(kit.login).not.toHaveBeenCalled();
});

test("waits for a pending wallet restore before starting login", async () => {
  const { BrowserLocalStorage } =
    await vi.importActual<typeof import("@wharfkit/session")>(
      "@wharfkit/session",
    );
  const saved = { default: true, chain: config.chain_id };
  await new BrowserLocalStorage().write("sessions", JSON.stringify([saved]));
  kit.getSessions.mockResolvedValue([saved]);
  kit.login.mockResolvedValue({ session: null });
  let finishRestore: () => void;
  kit.restore.mockImplementation(
    () =>
      new Promise((resolve) => {
        finishRestore = () => resolve(undefined);
      }),
  );
  await mountWallet(true);
  await act(async () => {
    await vi.waitFor(() => expect(kit.restore).toHaveBeenCalledWith(saved));
  });
  expect(container.querySelector('[role="status"]')?.textContent).toContain(
    "Restoring wallet session",
  );
  expect(container.querySelector('input[value="Login"]')).toBeNull();
  await act(async () => container.querySelector("button").click());
  expect(kit.login).not.toHaveBeenCalled();

  await act(async () => finishRestore());
  expect(kit.login).toHaveBeenCalledTimes(1);
  expect(container.querySelector('input[value="Login"]')).not.toBeNull();
});

test("offers a reload when wallet initialization fails before login", async () => {
  const reportError = vi.spyOn(console, "error").mockImplementation(() => {});
  kit.initialize.mockImplementationOnce(() => {
    throw new Error("Wallet initialization failed");
  });

  try {
    await mountWallet();
    await act(async () => {
      container.querySelector("button").click();
      await vi.waitFor(() => expect(kit.initialize).toHaveBeenCalledOnce());
    });
    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Wallet tools could not load.");
    expect(alert?.parentElement.querySelector("button")?.textContent).toBe(
      "Reload page",
    );
    expect(kit.login).not.toHaveBeenCalled();
  } finally {
    reportError.mockRestore();
  }
});

const id = "abc12345";
const executed = normalizeV2Transaction({
  trx_id: id,
  executed: true,
  actions: [
    { block_num: 101, act: { account: "eosio.token", name: "transfer" } },
  ],
});
const chain = {
  chain_id: config.chain_id,
  head_block_num: 105,
  last_irreversible_block_num: 101,
};
const status = () => container.querySelector('[role="status"]').textContent;
const warning = () => container.querySelector('[role="alert"]').textContent;
const link = () =>
  container.querySelector("#transactionAlertBox a")?.getAttribute("href");
const dismiss = () =>
  container.querySelector<HTMLButtonElement>(
    '[aria-label="Dismiss wallet message"]',
  );
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

const signed = { resolved: { transaction: { id } }, signatures: ["mock"] };
async function mountAction(
  transact = vi.fn().mockResolvedValue(signed),
  plugin = "anchor",
) {
  kit.login.mockResolvedValue({
    session: {
      actor: "sender",
      permission: "active",
      walletPlugin: { id: plugin },
      ui: {
        getTranslate: (namespace: string) => (key: string) =>
          namespace === "anchor" && key === "error.cancelled"
            ? "요청이 Anchor에서 취소되었습니다."
            : key,
      },
      setEndpoint: vi.fn(),
      transact,
      client: { v1: { chain: { send_transaction2: kit.broadcast } } },
    },
  });
  function Logout() {
    const { logout } = use(WalletContext);
    return (
      <button id="logout" onClick={logout}>
        Logout
      </button>
    );
  }
  function MockAction() {
    const { submitTransaction, session, transactionPending } =
      use(WalletContext);
    return (
      session && (
        <button
          id="send"
          aria-busy={transactionPending}
          onClick={() =>
            submitTransaction({
              actions: [{ account: "eosio.token", name: "transfer", data: {} }],
            })
          }
        >
          Send
        </button>
      )
    );
  }
  await act(async () => {
    root.render(
      <MemoryRouter>
        <WalletContextProvider>
          <WalletLogin />
          <MockAction />
          <Link to="/wallet/ram">Change page</Link>
          <Logout />
          <WalletTransactionAlert />
        </WalletContextProvider>
      </MemoryRouter>,
    );
  });
  await act(async () => {
    container.querySelector("button").click();
    await vi.waitFor(() => expect(kit.login).toHaveBeenCalledOnce());
  });
  vi.useFakeTimers();
  return container.querySelector<HTMLButtonElement>("#send");
}

function deferred<T>() {
  let resolve: (value: T) => void;
  let reject: (reason: unknown) => void;
  const promise = new Promise<T>((accept, refuse) => {
    resolve = accept;
    reject = refuse;
  });
  return { promise, resolve, reject };
}

test("locks immediately, distinguishes rejection from failure and allows retry", async () => {
  const request = deferred<never>();
  const transact = vi
    .fn()
    .mockReturnValueOnce(request.promise)
    .mockRejectedValueOnce(
      new Error("Error: 요청이 Anchor에서 취소되었습니다."),
    )
    .mockRejectedValueOnce(new Error("Failed to fetch"))
    .mockResolvedValueOnce(signed);
  const button = await mountAction(transact);
  await act(async () => {
    button.click();
    button.click();
  });
  expect(transact).toHaveBeenCalledOnce();
  expect(status()).toContain("Waiting for wallet");
  i18n.addResourceBundle("de", "translation", {
    wallet: { signing: "Signieren", waitingForApproval: "Warte auf Freigabe" },
  });
  try {
    await act(async () => {
      await i18n.changeLanguage("de");
    });
    expect(status()).toContain("Signieren");
    expect(status()).toContain("Warte auf Freigabe");
    expect(transact).toHaveBeenCalledOnce();
  } finally {
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    i18n.removeResourceBundle("de", "translation");
  }
  expect(dismiss()).toBeNull();
  await act(async () =>
    request.reject(
      new Error("AnchorRequestCancelledError: 취소 <b>prompt</b>"),
    ),
  );
  expect(warning()).toContain("Wallet request rejected");
  expect(warning()).toContain("취소 <b>prompt</b>");
  expect(warning()).not.toContain("AnchorRequestCancelledError");
  expect(container.querySelector("b")).toBeNull();
  await act(async () => button.click());
  expect(warning()).toContain("Wallet request rejected");
  await act(async () => button.click());
  expect(warning()).toContain("Transaction failed");
  expect(warning()).toContain("Failed to fetch");
  expect(kit.broadcast).not.toHaveBeenCalled();
  expect(button.getAttribute("aria-busy")).toBe("false");
  await act(async () => button.click());
  expect(link()).toBe("/transaction/abc12345");
  expect(status()).toContain("Transaction submitted");
});

test("keeps one signed transaction across broadcast, navigation, confirmation and finality", async () => {
  const broadcast = deferred<unknown>();
  kit.broadcast.mockReturnValueOnce(broadcast.promise);
  const transact = vi.fn().mockResolvedValue(signed);
  const button = await mountAction(transact);
  kit.getTransaction
    .mockRejectedValueOnce(new Error("not indexed"))
    .mockResolvedValue(executed);
  kit.getBlock.mockResolvedValueOnce(null).mockResolvedValue({
    block_num: 101,
    transactions: [{ status: "executed", trx: id }],
  });
  kit.getInfo
    .mockResolvedValueOnce({ ...chain, last_irreversible_block_num: 100 })
    .mockResolvedValueOnce({ ...chain, chain_id: "other" })
    .mockResolvedValue(chain);
  await act(async () => button.click());
  expect(transact).toHaveBeenCalledWith(expect.anything(), {
    broadcast: false,
  });
  expect(kit.broadcast).toHaveBeenCalledExactlyOnceWith({
    id,
    signatures: signed.signatures,
  });
  expect(status()).toContain("Broadcasting transaction");
  expect(link()).toBe("/transaction/abc12345");
  await act(async () => {
    button.click();
    broadcast.resolve({
      transaction_id: " abc12345 ",
      processed: { receipt: { status: "executed" }, block_num: 101 },
    });
  });
  await act(async () =>
    container.querySelector<HTMLAnchorElement>('a[href="/wallet/ram"]').click(),
  );
  await advance(1000);
  expect(status()).toContain("Transaction submitted");
  expect(kit.getAccount).toHaveBeenCalledOnce();
  await act(async () => button.click());
  await advance(2000);
  expect(status()).toContain("Transaction confirmed");
  expect(status()).toContain("block 101");
  expect(kit.getAccount).toHaveBeenCalledTimes(2);
  await act(async () => button.click());
  await advance(5000);
  expect(status()).toContain("Transaction confirmed");
  expect(button.getAttribute("aria-busy")).toBe("true");
  await advance(5000);
  expect(status()).toContain("Transaction irreversible");
  expect(link()).toBe("/transaction/abc12345");
  expect(button.getAttribute("aria-busy")).toBe("false");
  expect(transact).toHaveBeenCalledOnce();
  await advance(10000);
  expect(kit.getInfo).toHaveBeenCalledTimes(3);
  await act(async () => dismiss().click());
  expect(status()).toBe("");
});

test("keeps the signed ID on lost broadcast response and checks history without resending", async () => {
  kit.broadcast.mockRejectedValueOnce(new Error("Failed to fetch"));
  const button = await mountAction();
  kit.getTransaction.mockResolvedValue(executed);
  kit.getBlock.mockResolvedValue({
    block_num: 101,
    transactions: [{ status: "executed", trx: id }],
  });
  kit.getInfo.mockResolvedValue(chain);
  await act(async () => button.click());
  expect(warning()).toContain("Transaction status unknown");
  expect(link()).toBe("/transaction/abc12345");
  await act(async () => button.click());
  await advance(1000);
  expect(status()).toContain("Transaction irreversible");
  expect(kit.broadcast).toHaveBeenCalledOnce();
});

test("stops after missing or mismatched evidence and requires dismissing the warning to retry", async () => {
  const transact = vi.fn().mockResolvedValue(signed);
  const button = await mountAction(transact);
  kit.getTransaction
    .mockResolvedValueOnce({ ...executed, id: "other" })
    .mockRejectedValue(new Error("Unavailable"));
  await act(async () => button.click());
  await advance(60000);
  expect(warning()).toContain("Transaction status unknown");
  expect(warning()).toContain("Check your wallet history");
  expect(kit.getAccount).toHaveBeenCalledTimes(2);
  expect(link()).toBe("/transaction/abc12345");
  expect(kit.getInfo).not.toHaveBeenCalled();
  await act(async () => button.click());
  expect(transact).toHaveBeenCalledOnce();
  await act(async () => dismiss().click());
  expect(button.getAttribute("aria-busy")).toBe("false");
});

test("closing the cleos prompt leaves external execution unknown and blocks resubmission", async () => {
  const transact = vi
    .fn()
    .mockRejectedValue(new Error("Error: User cancelled"));
  const button = await mountAction(transact, "cleos");
  await act(async () => button.click());
  expect(warning()).toContain("Transaction status unknown");
  expect(link()).toBeUndefined();
  await act(async () => button.click());
  expect(transact).toHaveBeenCalledOnce();
  expect(kit.broadcast).not.toHaveBeenCalled();
});

test("keeps the nodeos rejection detail and link without retrying", async () => {
  kit.broadcast.mockRejectedValueOnce({
    error: {
      name: "tx_cpu_usage_exceeded",
      code: 3080004,
      details: [{ message: "billed CPU time exceeds the maximum" }],
    },
  });
  const button = await mountAction();
  await act(async () => button.click());
  expect(warning()).toContain("Transaction failed");
  expect(warning()).toContain("billed CPU time");
  expect(link()).toBe("/transaction/abc12345");
  expect(button.getAttribute("aria-busy")).toBe("false");
  await advance(5000);
  expect(kit.getTransaction).not.toHaveBeenCalled();
});

test("verifies the broadcast height against block receipts when history is offline", async () => {
  kit.broadcast.mockResolvedValueOnce({
    transaction_id: id,
    processed: { receipt: { status: "executed" }, block_num: 101 },
  });
  kit.getTransaction.mockRejectedValue(new Error("Unavailable"));
  kit.getBlock.mockResolvedValue({
    block_num: 101,
    transactions: [{ status: "executed", trx: { id } }],
  });
  kit.getInfo.mockResolvedValue(chain);
  const button = await mountAction();
  await act(async () => button.click());
  await advance(1000);
  expect(status()).toContain("Transaction irreversible");
  expect(kit.broadcast).toHaveBeenCalledOnce();
});

test("rejects stale history at finality and follows the transaction to its new block", async () => {
  kit.getTransaction
    .mockResolvedValueOnce(executed)
    .mockResolvedValueOnce(executed)
    .mockResolvedValue({ ...executed, block_num: 103 });
  kit.getBlock
    .mockResolvedValueOnce({ block_num: 101, transactions: [] })
    .mockResolvedValueOnce(null)
    .mockResolvedValue({
      block_num: 103,
      transactions: [{ status: "executed", trx: id }],
    });
  kit.getInfo
    .mockResolvedValueOnce(chain)
    .mockResolvedValue({ ...chain, last_irreversible_block_num: 103 });
  const button = await mountAction();
  await act(async () => button.click());
  await advance(3000);
  expect(warning()).toContain("Transaction status unknown");
  await advance(2000);
  expect(status()).toContain("Executed in block 103");
  await advance(5000);
  expect(status()).toContain("Transaction irreversible");
  expect(link()).toBe("/transaction/abc12345");
});

test("retains confirmation and stops polling if finality stays unavailable", async () => {
  kit.getTransaction.mockResolvedValue(executed);
  kit.getInfo.mockRejectedValue(new Error("Unavailable"));
  const button = await mountAction();
  await act(async () => button.click());
  await advance(241000);
  expect(warning()).toContain("Finality unknown");
  expect(warning()).toContain("Confirmed in block 101");
  expect(link()).toBe("/transaction/abc12345");
  kit.getInfo.mockClear();
  await advance(10000);
  expect(kit.getInfo).not.toHaveBeenCalled();
});

test("logout aborts pending reads and ignores a late execution response", async () => {
  const lookup = deferred<typeof executed>();
  kit.getTransaction.mockReturnValue(lookup.promise);
  const button = await mountAction();
  await act(async () => button.click());
  await advance(1000);
  const { signal } = kit.getTransaction.mock.calls[0][1];
  await act(async () =>
    container.querySelector<HTMLButtonElement>("#logout").click(),
  );
  expect(signal.aborted).toBe(true);
  await act(async () => lookup.resolve(executed));
  expect(status()).toBe("");
  expect(kit.getInfo).not.toHaveBeenCalled();
  expect(kit.getAccount).toHaveBeenCalledOnce();
});
