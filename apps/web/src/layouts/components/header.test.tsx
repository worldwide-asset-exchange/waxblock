// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import config from "../../app/config";
import {
  WalletContext,
  type WalletContextType,
} from "../../app/contexts/wallet-context";
import Header from "./header";

vi.mock("./search", () => ({ default: () => null }));
vi.mock("./network-selector", () => ({ default: () => null }));

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  const wallet = {
    multisig: { mode: true },
    sessionKit: {
      walletPlugins: [],
      getSessions: async () => [
        {
          actor: "example",
          permission: "active",
          chain: config.chain_id,
          walletPlugin: { id: "test" },
        },
      ],
    },
  } as unknown as WalletContextType;
  await act(async () =>
    root.render(
      <MemoryRouter>
        <WalletContext value={wallet}>
          <Header />
        </WalletContext>
      </MemoryRouter>,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

test("saved account controls have names and Escape returns to Login", async () => {
  const login = container.querySelector<HTMLButtonElement>("button.login")!;
  await act(async () => login.click());
  expect(login.getAttribute("aria-expanded")).toBe("true");
  expect(
    container.querySelector('a[aria-label="Open account page for example"]'),
  ).not.toBeNull();
  const remove = container.querySelector<HTMLButtonElement>(
    'button[aria-label="Remove example (active) from this list"]',
  )!;
  await act(async () => {
    remove.focus();
    remove.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
  });
  expect(login.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(login);
});

test("More opens without hover, dismisses on focus exit and restores focus on Escape", async () => {
  const more = container.querySelector<HTMLButtonElement>("nav button")!;
  const menu = document.getElementById(more.getAttribute("aria-controls")!)!;
  expect(menu.hidden).toBe(true);
  await act(async () => more.click());
  expect(menu.hidden).toBe(false);
  expect(menu.querySelector('a[href="/transactions"]')?.textContent).toBe(
    "Transactions",
  );
  expect(more.getAttribute("aria-expanded")).toBe("true");
  const link = menu.querySelector("a")!;
  await act(async () => {
    link.focus();
    link.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
  });
  expect(menu.hidden).toBe(true);
  expect(document.activeElement).toBe(more);
  await act(async () => more.click());
  await act(async () => {
    link.focus();
    container.querySelector<HTMLElement>('a[aria-label="Settings"]')!.focus();
  });
  expect(more.getAttribute("aria-expanded")).toBe("false");
});
