// @vitest-environment happy-dom
import { act, useContext } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import Wallet from "../../views/wallet/wallet";
import WalletTransactionAlert from "../components/wallet-transaction-alert";
import WalletLoadAlert from "../components/wallet-load-alert";
import config from "../config";
import { WalletContext } from "./wallet-context";
import { WalletContextProvider } from "./wallet-provider";

const kit = vi.hoisted(() => ({
  initialize: vi.fn(),
  getSessions: vi.fn(),
  login: vi.fn(),
  restore: vi.fn(),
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
  },
}));
vi.mock("@wharfkit/web-ui", () => ({ WebUI: class {} }));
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
    getAccount: async () => null,
    getBalances: async () => ({}),
    getTableRows: async () => ({}),
    getAccInfo: async () => null,
  },
}));
vi.mock("../services/endpointHealth", () => ({
  ensureHealthyEndpoint: async () => undefined,
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.clearAllMocks();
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
});

function WalletLogin() {
  const wallet = useContext(WalletContext);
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

test("initializes WharfKit on login and reuses the kit", async () => {
  kit.login.mockResolvedValue({ session: null });
  await mountWallet();
  expect(kit.initialize).not.toHaveBeenCalled();

  await act(async () => {
    container.querySelector("button").click();
    await vi.waitFor(() => expect(kit.login).toHaveBeenCalledTimes(1));
  });
  await act(async () => container.querySelector("button").click());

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

test("locks signing immediately, announces errors and unlocks for a successful retry", async () => {
  const transact = vi.fn();
  let reject: (reason: unknown) => void;
  const pending = new Promise((_, rejectRequest) => {
    reject = rejectRequest;
  });
  transact
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce({ response: { transaction: { id: "abc12345" } } });
  kit.login.mockResolvedValue({
    session: {
      actor: "sender",
      permission: "active",
      setEndpoint: vi.fn(),
      transact,
    },
  });
  function MockAction() {
    const { submitTransaction, session } = useContext(WalletContext);
    return (
      session && (
        <button
          id="send"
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
          <WalletTransactionAlert />
        </WalletContextProvider>
      </MemoryRouter>,
    );
  });
  await act(async () => {
    container.querySelector("button").click();
    await vi.waitFor(() => expect(kit.login).toHaveBeenCalledOnce());
  });
  const button = container.querySelector<HTMLButtonElement>("#send");
  await act(async () => {
    button.click();
    button.click();
  });
  expect(transact).toHaveBeenCalledOnce();
  expect(container.querySelector('[role="status"]').textContent).toContain(
    "Waiting for wallet",
  );
  await act(async () =>
    reject({ code: 500, message: "Cancelled <b>prompt</b>" }),
  );
  expect(container.querySelector('[role="alert"]').textContent).toContain(
    "Cancelled <b>prompt</b>",
  );
  expect(container.querySelector("b")).toBeNull();
  await act(async () => button.click());
  expect(transact).toHaveBeenCalledTimes(2);
  expect(
    container.querySelector('[role="status"] a').getAttribute("href"),
  ).toBe("/transaction/abc12345");
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[aria-label="Dismiss wallet message"]')
      .click(),
  );
  expect(container.querySelector('[role="status"]').textContent).toBe("");
});
