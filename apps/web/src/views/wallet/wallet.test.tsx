// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Routes, Route } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import {
  WalletContext,
  type WalletContextType,
} from "../../app/contexts/wallet-context";
import Msig from "./msig";
import Advanced from "./permissions/advanced";
import Basic from "./permissions/basic";
import LinkAuth from "./permissions/link-auth";
import Permissions from "./permissions/permissions";
import PowerUp from "./powerup";
import Buy from "./ram/buy";
import Ram from "./ram/ram";
import Resources from "./resources/resources";
import Stake from "./resources/stake";
import Unstake from "./resources/unstake/unstake";
import FormatKeys from "./utilities/format-keys";
import UploadContract from "./utilities/upload-contract";
import Utilities from "./utilities/utilities";
import Wallet from "./wallet";

vi.mock("react-helmet-async", () => ({ Helmet: () => null }));
vi.mock("./components/account-summary", () => ({
  default: () => <p>Expanded details</p>,
}));
vi.mock("../../app/services/blockchainApiManager", () => ({
  default: {
    getInfo: async () => ({}),
    getTableRows: async () => ({}),
    getTableByScope: async () => ({}),
    getAbi: async () => ({}),
  },
}));
const key = "EOS6MaytrNBhMraUmvYHqxyB6UFTdZmvA2jXgRu1f45m59aDqZb4K";
const submitTransaction = vi.fn();
const wallet = {
  session: { actor: "sender", permission: "active" },
  walletAccount: {
    account: {
      account_name: "sender",
      core_liquid_balance: "123456789.01234567 WAX",
      permissions: [
        {
          perm_name: "pay",
          parent: "active",
          required_auth: { threshold: 1, keys: [{ key, weight: 1 }] },
        },
      ],
    },
  },
  submitTransaction,
} as unknown as WalletContextType;

let container: HTMLDivElement;
let root: Root;
let queries: QueryClient;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  submitTransaction.mockClear();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  queries = new QueryClient();
});
afterEach(async () => {
  await act(async () => root.unmount());
  queries.clear();
  container.remove();
  vi.unstubAllGlobals();
});

async function mount(
  element: ReactNode,
  path = "/wallet/transfer",
  value = wallet,
) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={queries}>
        <MemoryRouter initialEntries={[path]}>
          <WalletContext value={value}>{element}</WalletContext>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
}
const get = (selector: string) =>
  container.querySelector<HTMLInputElement>(selector)!;
async function click(selector: string) {
  await act(async () => get(selector).click());
}
async function fill(selector: string, value: string) {
  await act(async () => {
    const input = get(selector);
    if (input.tagName === "SELECT") {
      input.value = value;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
}
const submit = 'input[type="submit"]';
const confirm = "dialog.permission-review button:last-child";

test.each([
  [
    "/wallet/utilities",
    Utilities,
    "Key Generator",
    "upload-contract",
    "Upload Contract",
  ],
  ["/wallet/resources", Resources, "Stake", "refund", "Refund"],
  ["/wallet/permissions", Permissions, "Simple", "link-auth", "Link Auth"],
] as const)(
  "%s tabs select the default and follow links",
  async (base, Page, first, slug, last) => {
    await mount(<Page />, base, { ...wallet, session: null });
    const selected = 'nav a[aria-current="page"]';
    expect(get(selected).textContent).toBe(first);
    await click('nav a[href="' + base + "/" + slug + '"]');
    expect(get(selected).textContent).toBe(last);
  },
);

test("task pages show network, account and exact funds with a separate tools menu", async () => {
  await mount(<Wallet />);
  expect(get(".wallet-context").textContent).toContain("WAX mainnet");
  expect(get(".wallet-context").textContent).toContain("sender");
  expect(get(".wallet-context").textContent).toContain(
    "123,456,789.01234567 WAX",
  );
  expect(container.textContent).not.toContain("Expanded details");
  await click(".wallet-context button");
  expect(container.textContent).toContain("Expanded details");
  const trigger = get(".wallet_tools_trigger");
  expect(trigger.type).toBe("button");
  expect(trigger.textContent).toContain("Wallet tools");
  await click(".wallet_tools_trigger");
  expect(get("dialog[open] [aria-current=page]").textContent).toBe(
    "Transfer Tokens",
  );
});
test("overview stays expanded", async () => {
  await mount(<Wallet />, "/wallet");
  expect(container.textContent).toContain("Expanded details");
  expect(get(".wallet-context")).toBeNull();
});
test("uses the system token when the provider omits core_liquid_balance", async () => {
  await mount(<Wallet />, "/wallet/transfer", {
    ...wallet,
    walletAccount: {
      ...wallet.walletAccount,
      account: { account_name: "sender" },
      balances: [
        {
          contract: "eosio.token",
          currency: "WAX",
          amount: "1.23456789",
          decimals: 8,
        },
      ],
    },
  });
  expect(get(".wallet-context").textContent).toContain("1.23456789 WAX");
});
test("does not show another account's balance while switching", async () => {
  await mount(<Wallet />, "/wallet/transfer", {
    ...wallet,
    walletAccount: {
      ...wallet.walletAccount,
      account: { account_name: "other", core_liquid_balance: "8 WAX" },
    },
  });
  expect(get(".wallet-context").textContent).toContain("Unavailable");
  expect(get(".wallet-context").textContent).not.toContain("8 WAX");
});
test.each([
  ["stake", <Stake key="stake" />],
  [
    "buy RAM",
    <Routes key="ram">
      <Route element={<Ram />}>
        <Route path="*" element={<Buy />} />
      </Route>
    </Routes>,
  ],
  ["PowerUp", <PowerUp key="powerup" />],
])(
  "%s receiver can be cleared without silently falling back to self",
  async (_, form) => {
    await mount(form);
    expect(get("#wallet-receiver").value).toBe("sender");
    await fill("#wallet-receiver", "");
    await act(async () => {
      get("form").dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    expect(get("#wallet-receiver").value).toBe("");
    expect(get("#wallet-receiver").getAttribute("aria-describedby")).toBe(
      "wallet-receiver-error",
    );
    expect(document.activeElement).toBe(get("#wallet-receiver"));
    expect(submitTransaction).not.toHaveBeenCalled();
  },
);
test("rejects zero and overprecision stakes, and resets the ownership choice on receiver changes", async () => {
  await mount(<Stake />);
  await click(submit);
  expect(document.activeElement).toBe(get("#wallet-cpu"));
  await fill("#wallet-receiver", "alice");
  await click("#transfer-stake");
  await fill("#wallet-cpu", "1.000000001");
  await click(submit);
  expect(submitTransaction).not.toHaveBeenCalled();
  await fill("#wallet-receiver", "bob");
  await fill("#wallet-cpu", "1.5");
  await click(submit);
  expect(submitTransaction.mock.calls[0][0].actions[0].data).toMatchObject({
    receiver: "bob",
    transfer: false,
    stake_cpu_quantity: "1.50000000 WAX",
    stake_net_quantity: "0.00000000 WAX",
  });
});
test("validates public keys and requires explicit confirmation of an owner replacement", async () => {
  await mount(<Basic />);
  await click(submit);
  expect(get("#wallet-active-error")).toBeTruthy();
  await fill("#wallet-owner", "invalid");
  await click(submit);
  expect(get("dialog")).toBeNull();
  await fill("#wallet-owner", key);
  await click(submit);
  const review = get("dialog[open]");
  expect(review.textContent).toContain("sender@owner");
  expect(review.textContent).toContain(key);
  await click("dialog button:first-child");
  expect(get("dialog")).toBeNull();
  expect(submitTransaction).not.toHaveBeenCalled();
  await click(submit);
  await click(confirm);
  expect(submitTransaction.mock.calls[0][0].actions[0].data).toMatchObject({
    permission: "owner",
    parent: "",
    auth: { keys: [{ key, weight: 1 }] },
  });
});
test("reviews advanced changes and deletion separately", async () => {
  await mount(<Advanced />);
  await fill("#change-permission", "pay");
  await click(submit);
  expect(get("dialog").textContent).toContain("Set pay permission");
  await click("dialog button:first-child");
  await click(".delete_pubkey");
  expect(get("dialog").textContent).toContain("Delete pay permission");
  expect(submitTransaction).not.toHaveBeenCalled();
  await click(confirm);
  expect(submitTransaction.mock.calls[0][0].type).toBe("deleteauth");
});
test.each(["linkauth", "unlinkauth"])(
  "reviews %s for all actions even without optional ABI results",
  async (name) => {
    await mount(<LinkAuth />);
    if (name === "linkauth") await fill("#link-permission", "pay");
    await fill("#contract-0", "eosio.token");
    await fill("#contract-0-action", "All");
    await click("#" + name);
    expect(get("dialog").textContent).toContain("eosio.token");
    expect(get("dialog").textContent).toContain("All actions");
    expect(submitTransaction).not.toHaveBeenCalled();
    await click(confirm);
    expect(submitTransaction.mock.calls[0][0].actions[0]).toEqual({
      account: "eosio",
      name,
      data: {
        account: "sender",
        code: "eosio.token",
        type: "*",
        ...(name === "linkauth" ? { requirement: "pay" } : {}),
      },
    });
  },
);

test("malformed keys show an associated error without echoing the input", async () => {
  await mount(<FormatKeys />);
  await fill("#format-public", "invalid-input");
  await click('input[value="Format public key"]');
  expect(get("#format-public").getAttribute("aria-describedby")).toBe(
    "format-public-error",
  );
  expect(get('[role="alert"]').textContent).toBe("Enter a valid public key.");
});

test("upload without files never opens a signing request", async () => {
  const setTransactionAlert = vi.fn();
  await mount(<UploadContract />, "/wallet/utilities/upload-contract", {
    ...wallet,
    setTransactionAlert,
  });
  await click('input[value="Upload"]');
  expect(setTransactionAlert).toHaveBeenCalledWith(
    expect.objectContaining({ type: "error" }),
  );
  expect(submitTransaction).not.toHaveBeenCalled();
});

test("unstake selection survives a mouse press without native button focus", async () => {
  await mount(<Unstake />, "/wallet/resources/unstake", {
    ...wallet,
    walletAccount: {
      ...wallet.walletAccount,
      delband: {
        rows: [
          {
            to: "alice",
            cpu_weight: "1.12345678 WAX",
            net_weight: "0.00000001 WAX",
          },
        ],
      },
    },
  });
  const receiver = get("#wallet-receiver");
  await act(async () => receiver.focus());
  const option = get(".autocomplete-items button");
  await act(async () => {
    const press = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
    });
    if (option.dispatchEvent(press)) receiver.blur();
  });
  await click(".autocomplete-items button");
  expect(receiver.value).toBe("alice");
  expect(get("#wallet-cpu").value).toBe("1.12345678");
  expect(get("#wallet-net").value).toBe("0.00000001");
  expect(submitTransaction).not.toHaveBeenCalled();
});

test("multisig fields keep their labels and values when an earlier action is removed", async () => {
  await mount(<Msig />, "/wallet/msig", {
    ...wallet,
    multisig: { mode: false, walletTransaction: null },
  });
  await click(".add_action");
  await click(".add_action");
  const inputs = container.querySelectorAll<HTMLInputElement>(
    '.action_row input[id$="-contract"]',
  );
  expect(inputs).toHaveLength(2);
  expect(inputs[0].id).not.toBe(inputs[1].id);
  await fill("#" + inputs[1].id, "eosio.token");
  await click(".delete_act");
  expect(get(".action_row label[for]").getAttribute("for")).toBe(inputs[1].id);
  expect(get("#" + inputs[1].id).value).toBe("eosio.token");
});
