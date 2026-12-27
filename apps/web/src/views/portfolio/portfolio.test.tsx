// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { SerializedSession } from "@wharfkit/session";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import config from "../../app/config";
import {
  WalletContext,
  type WalletContextType,
} from "../../app/contexts/wallet-context";
import ApiManager from "../../app/services/apiManager";
import chain from "../../app/services/blockchainApiManager";
import { loadAccount } from "./load-account";
import Portfolio from "./portfolio";

// The Node build of jdenticon cannot draw into a browser element.
vi.mock("react-jdenticon", () => ({ default: () => null }));
vi.mock("../../app/services/tokenLogoSources", () => ({
  fetchTokenLogoRegistry: async () => [
    {
      contract: "example",
      symbol: "COIN",
      logo: "https://example.com/token.png",
    },
  ],
}));

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;
const originalNetwork = config.network_type;
const storageKey = "waxblock.portfolio.mainnet." + config.chain_id;
const find = (selector: string) =>
  container.querySelector<HTMLElement>(selector);
const settle = () => act(async () => vi.advanceTimersByTimeAsync(10));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  config.network_type = "mainnet";
  vi.spyOn(chain, "getAccount").mockImplementation(async (name) => ({
    account_name: name,
    core_liquid_balance: "2.00000000 WAX",
  }));
  vi.spyOn(chain, "getTableRows").mockResolvedValue({ rows: [] });
  vi.spyOn(chain, "getBalances").mockResolvedValue({
    balances: [{ contract: "example", currency: "COIN", amount: 5 }],
  });
  vi.spyOn(ApiManager, "getTokens").mockResolvedValue([
    { account: "eosio.token", symbol: "WAX", marketdata: { price_usd: 0.5 } },
  ]);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  client.clear();
  config.network_type = originalNetwork;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  vi.useRealTimers();
});

async function render(wallet: WalletContextType | null = null) {
  await act(async () =>
    root.render(
      <HelmetProvider>
        <MemoryRouter>
          <QueryClientProvider client={client}>
            <WalletContext value={wallet}>
              <Portfolio />
            </WalletContext>
          </QueryClientProvider>
        </MemoryRouter>
      </HelmetProvider>,
    ),
  );
  await settle();
}
async function click(selector: string) {
  await act(async () => find(selector).click());
  await settle();
}
const tokensTab = '[role="tab"]:last-child';
const accountsTab = '[role="tab"]:first-child';
async function add(value: string) {
  if (!find("textarea")) await click(".portfolio-heading .primary");
  const input = find("textarea") as HTMLTextAreaElement;
  input.value = value;
  await click('.portfolio-add button[type="submit"]');
}

test("tracks public accounts without a wallet, rejects duplicates, and isolates saved names by network", async () => {
  localStorage.setItem(storageKey, "broken JSON");
  await render();
  expect(find(".portfolio-import")).toBeNull();
  expect(chain.getAccount).not.toHaveBeenCalled();
  expect(ApiManager.getTokens).not.toHaveBeenCalled();
  await add("bad account");
  expect(find("textarea").getAttribute("aria-invalid")).toBe("true");
  expect(chain.getAccount).not.toHaveBeenCalled();
  await add(" ALICE ");
  await add("alice");
  expect(find('[role="alert"]').textContent).toContain("already");
  await add("bob");
  expect(chain.getAccount).toHaveBeenCalledTimes(2);
  expect(find(".portfolio-combined dl").textContent).toContain("4 WAX");
  expect(find(".portfolio-combined button").textContent).toContain(
    "1 unpriced",
  );
  expect(find("section[aria-label=alice]").textContent).toContain("$1.00");
  expect(find("section[aria-label=bob] a").getAttribute("href")).toBe(
    "/account/bob",
  );
  await click(".portfolio-combined button");
  expect(find("table").textContent).toContain("Unpriced");
  expect(find('table img[src="https://example.com/token.png"]')).not.toBeNull();
  config.network_type = "testnet";
  await render();
  expect(find("section")).toBeNull();
  await add("testuser");
  expect(find("dl").textContent).toContain("USD unavailable");
  expect(ApiManager.getTokens).toHaveBeenCalledTimes(1);
  config.network_type = "mainnet";
  await render();
  expect(find("section[aria-label=testuser]")).toBeNull();
  await click("section[aria-label=alice] button");
  await click(".portfolio-remove");
  expect(find(".portfolio-combined dl").textContent).toContain("2 WAX");
  expect(JSON.parse(localStorage.getItem(storageKey)).accounts).toEqual([
    { name: "bob", label: "" },
  ]);
});

test("imports unique connected names for this chain only, preserving labels and balance privacy", async () => {
  const existing = { name: "alice", label: "Savings" };
  localStorage.setItem(
    storageKey,
    JSON.stringify({ accounts: [existing], hidden: true }),
  );
  const session: SerializedSession = {
    actor: "bob",
    permission: "active",
    chain: config.chain_id,
    walletPlugin: { id: "anchor", data: { example: "private session data" } },
  };
  const sessions: SerializedSession[] = [
    session,
    { ...session, permission: "owner" },
    { ...session, actor: "alice" },
    { ...session, actor: "other", chain: "f".repeat(64) },
    { ...session, actor: "bad!" },
  ];
  const wallet = {
    session: { actor: "carol", chain: { id: config.chain_id } },
    sessionKit: { getSessions: async () => sessions },
  } as unknown as WalletContextType;
  await render(wallet);
  expect(find(".portfolio-import").textContent).toContain(
    "Import connected accounts (2)",
  );
  expect(chain.getAccount).toHaveBeenCalledTimes(1);
  await click(".portfolio-import");
  expect(JSON.parse(localStorage.getItem(storageKey))).toEqual({
    accounts: [
      existing,
      { name: "carol", label: "" },
      { name: "bob", label: "" },
    ],
    hidden: true,
  });
  expect(chain.getAccount).toHaveBeenCalledTimes(3);
  expect(find(".portfolio-import")).toBeNull();
  expect(find(".portfolio-imported").textContent).toContain(
    "All connected accounts",
  );
  await settle();
  expect(document.activeElement).toBe(find(".portfolio-imported"));
  await click('[aria-label="Details for bob"]');
  await click(".portfolio-remove");
  expect(find(".portfolio-import").textContent).toContain("(1)");
  await click(".portfolio-import");
  expect(find(".portfolio-notice")).toBeNull();
  expect(container.querySelectorAll(".portfolio-account")).toHaveLength(3);
});

test("retries reading saved wallet names without requiring an active session or blocking manual additions", async () => {
  const getSessions = vi
    .fn()
    .mockRejectedValueOnce(new Error("Wallet unavailable"))
    .mockResolvedValue([{ actor: "alice", chain: config.chain_id }]);
  await render({ sessionKit: { getSessions } } as unknown as WalletContextType);
  expect(find('[role="alert"]').textContent).toContain(
    "Could not load connected accounts",
  );
  await add("bob");
  await click(".portfolio-heading [role=alert] + button");
  expect(find(".portfolio-import").textContent).toContain("(1)");
  await click(".portfolio-import");
  expect(find("section[aria-label=alice]")).not.toBeNull();
  expect(find("section[aria-label=bob]")).not.toBeNull();
});

test("partial results remain visible and refresh replaces them without double counting", async () => {
  localStorage.setItem(
    storageKey,
    JSON.stringify(["alice", " ALICE ", null, "wrong!", "bob"]),
  );
  vi.mocked(chain.getAccount).mockRejectedValueOnce(new Error("missing"));
  vi.mocked(chain.getBalances).mockRejectedValueOnce(new Error("offline"));
  vi.mocked(chain.getTableRows).mockRejectedValueOnce(new Error("offline"));
  vi.mocked(ApiManager.getTokens).mockRejectedValueOnce(new Error("offline"));
  await render();
  expect(find("section[aria-label=alice]").textContent).toContain(
    "Could not load",
  );
  expect(find("section[aria-label=bob]").textContent).toContain(
    "Staked balance may be incomplete",
  );
  expect(find("section[aria-label=bob]").textContent).toContain(
    "Some token balances",
  );
  expect(container.textContent).toContain("only the balances");
  expect(find(".portfolio-combined dl").textContent).toContain("2 WAX");
  expect(find(".portfolio-combined dl").textContent).toContain(
    "USD unavailable",
  );
  await click('[aria-label="Retry alice"]');
  expect(chain.getAccount).toHaveBeenCalledTimes(3);
  expect(find('[aria-label="Retry alice"]')).toBeNull();
  expect(find('[aria-label="Retry bob"]')).not.toBeNull();
  await click(".portfolio-status button");
  expect(find(".portfolio-warning")).toBeNull();
  expect(find(".portfolio-combined dl").textContent).toContain("$2.00");
  expect(find(".portfolio-combined dl").textContent).toContain("4 WAX");
  expect(find("time").textContent).toContain("Last updated");
  await click(tokensTab);
  expect(find("table").textContent).toContain("COIN");
});

test("localnet uses its configured history service and never requests mainnet prices", async () => {
  config.network_type = "localnet";
  const history = vi.spyOn(chain, "getV2Tokens").mockResolvedValue({
    tokens: [{ contract: "example", symbol: "LOCAL", amount: "1.00000001" }],
  });
  await render();
  await add("alice");
  expect(history).toHaveBeenCalledWith("alice", expect.any(AbortSignal));
  expect(chain.getBalances).not.toHaveBeenCalled();
  expect(ApiManager.getTokens).not.toHaveBeenCalled();
  await click(tokensTab);
  expect(find("table").textContent).toContain("LOCAL");
  expect(find(".portfolio-combined dl").textContent).toContain(
    "USD unavailable",
  );
});

test("keeps the list usable when storage is blocked", async () => {
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  });
  await render();
  await add("alice");
  expect(find('[role="alert"]').textContent).toContain("storage");
  expect(find("section[aria-label=alice]").textContent).toContain("2 WAX");
  await click('[aria-label="Details for alice"]');
  (find('[name="label"]') as HTMLInputElement).value = "Savings";
  await click(".portfolio-details form button");
  expect(find(".portfolio-identity strong").textContent).toBe("Savings");
  expect(container.textContent).not.toContain("Label saved");
});

test("bulk addition is atomic and deduplicates pasted and existing names", async () => {
  await render();
  await add("alice, bad! ,bob");
  expect(find('[role="alert"]').textContent).toContain("bad!");
  expect(chain.getAccount).not.toHaveBeenCalled();
  await add(" ALICE, bob, alice,\n carol, ");
  expect(find("textarea")).toBeNull();
  await add("bob,dan");
  expect(chain.getAccount).toHaveBeenCalledTimes(4);
  expect(find(".portfolio-combined").textContent).toContain("8 WAX");
  expect(find(".portfolio-account .row-share").textContent).toContain("25%");
});

test("labels survive removal, undo and reload, including the last tracked account", async () => {
  await render();
  await add("alice");
  await click('[aria-label="Details for alice"]');
  (find('[name="label"]') as HTMLInputElement).value = " Savings ";
  await click(".portfolio-details form button");
  expect(find(".portfolio-identity strong").textContent).toBe("Savings");
  await click(".portfolio-remove");
  expect(find(".portfolio-account")).toBeNull();
  await click(".portfolio-notice button");
  await settle();
  expect(document.activeElement).toBe(find(".portfolio-heading .primary"));
  expect(find(".portfolio-identity strong").textContent).toBe("Savings");
  config.network_type = "testnet";
  await render();
  config.network_type = "mainnet";
  await render();
  expect(find(".portfolio-identity strong").textContent).toBe("Savings");
  expect(find(".portfolio-identity a").getAttribute("href")).toBe(
    "/account/alice",
  );
});

test("sorts by priced value, liquid and name, then masks amounts, rank and allocation in both views", async () => {
  vi.mocked(chain.getAccount).mockImplementation(async (name) => ({
    account_name: name,
    core_liquid_balance: name === "bob" ? "18 WAX" : "2 WAX",
  }));
  vi.mocked(chain.getBalances).mockImplementation(async (name) => ({
    balances: [
      { contract: "example", currency: "AIR", amount: 1000 },
      { contract: "example", currency: "BETA", amount: 1 },
      {
        contract: "example",
        currency: "COIN",
        amount: name === "carol" ? 42 : 1,
      },
    ],
  }));
  vi.mocked(ApiManager.getTokens).mockResolvedValue([
    { account: "eosio.token", symbol: "WAX", marketdata: { price_usd: 0.5 } },
    { account: "example", symbol: "COIN", marketdata: { price_usd: 1 } },
    { account: "example", symbol: "BETA", marketdata: { price_usd: 1 } },
  ]);
  await render();
  await add("bob,alice,carol");
  const order = () =>
    Array.from(container.querySelectorAll(".portfolio-account"), (el) =>
      el.getAttribute("aria-label"),
    );
  async function sort(value: string) {
    const field = find("select") as HTMLSelectElement;
    field.value = value;
    await act(async () => {
      field.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  expect(order()).toEqual(["carol", "bob", "alice"]);
  expect(find(".row-share").textContent).toContain("75.9%");
  await sort("liquid");
  expect(order()[0]).toBe("bob");
  await sort("name");
  expect(order()).toEqual(["alice", "bob", "carol"]);
  await click(".portfolio-sort button");
  expect(order()[0]).toBe("carol");
  await click('[aria-label="Details for carol"]');
  expect(find("table").textContent).toContain("$42.00");
  const symbols = () =>
    Array.from(
      container.querySelectorAll("tbody th bdi"),
      (el) => el.textContent,
    );
  expect(symbols()).toEqual(["WAX", "COIN", "BETA", "AIR"]);
  await click('[aria-label="Hide balances"]');
  expect(order()[0]).toBe("alice");
  expect(find(".row-share [style]")).toBeNull();
  expect(container.textContent).not.toMatch(/\$|%|\d WAX/);
  expect(find("table").textContent).not.toContain("42");
  await click('[aria-label="Details for carol"]');
  await click(tokensTab);
  expect(find("table").textContent).not.toMatch(/\$|44|22/);
  expect(symbols()).toEqual(["AIR", "BETA", "COIN", "WAX"]);
  await click(accountsTab);
  config.network_type = "testnet";
  await render();
  config.network_type = "mainnet";
  await render();
  expect(container.textContent).not.toContain("$58.00");
  await click('[aria-label="Show balances"]');
  expect(container.textContent).toContain("$58.00");
});

test("keeps partial stake when a large delegation table exceeds the page budget", async () => {
  let page = 0;
  vi.mocked(chain.getTableRows).mockImplementation(async () => ({
    rows: [
      {
        from: "alice",
        to: "user" + ++page,
        cpu_weight: "1 WAX",
        net_weight: "0 WAX",
      },
    ],
    next_key: String(page),
    more: page < 20,
  }));
  const { signal } = new AbortController();
  const result = await loadAccount("alice", signal);
  expect(chain.getBalances).toHaveBeenCalledWith("alice", signal);
  expect(result.staked).toBe(10n * 10n ** 18n);
  expect(result.missingStake).toBe(true);
});

test("limits active account loads, skips removed queued accounts and follows delegation pages", async () => {
  const controllers = Array.from({ length: 6 }, () => new AbortController());
  let resume: () => void;
  const pause = new Promise<void>((resolve) => {
    resume = resolve;
  });
  vi.mocked(chain.getAccount).mockImplementation(async (name) => {
    await pause;
    return { account_name: name };
  });
  vi.mocked(chain.getTableRows).mockImplementation(
    async ({ scope, lower_bound }) => ({
      rows: [
        {
          from: scope,
          to: lower_bound || "recipient",
          cpu_weight: "1 WAX",
          net_weight: "0 WAX",
        },
      ],
      more: !lower_bound,
      next_key: "second",
    }),
  );
  const names = ["alice", "bob", "carol", "dan", "eve", "fred"];
  const results = Promise.allSettled(
    names.map((name, i) => loadAccount(name, controllers[i].signal)),
  );
  expect(chain.getAccount).toHaveBeenCalledTimes(3);
  controllers[3].abort();
  resume();
  const settled = await results;
  expect(chain.getAccount).toHaveBeenCalledTimes(5);
  expect(settled[3].status).toBe("rejected");
  expect(settled[5]).toMatchObject({
    status: "fulfilled",
    value: { staked: 2n * 10n ** 18n, missingStake: false },
  });
});
