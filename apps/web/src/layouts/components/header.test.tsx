// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { de } from "date-fns/locale/de";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import config from "../../app/config";
import {
  WalletContext,
  type WalletContextType,
} from "../../app/contexts/wallet-context";
import { languages, selectLanguage } from "../../app/i18n";
import Header from "./header";

vi.mock("./search", () => ({ default: () => null }));
vi.mock("./network-selector", () => ({ default: () => null }));

let container: HTMLDivElement;
let root: Root;
const registered = { ...languages };

beforeEach(() => {
  for (const code of Object.keys(languages))
    if (code !== "en") delete languages[code];
  vi.spyOn(navigator, "languages", "get").mockReturnValue(["en"]);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

async function mountHeader() {
  const wallet = {
    multisig: { mode: true },
    hasWalletHistory: true,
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
          <QueryClientProvider client={new QueryClient()}>
            <Header />
          </QueryClientProvider>
        </WalletContext>
      </MemoryRouter>,
    ),
  );
}

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  delete languages.de;
  await selectLanguage("");
  Object.assign(languages, registered);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("the header omits the language selector with just English", async () => {
  await mountHeader();
  expect(
    container.querySelector('.header_actions [role="combobox"]'),
  ).toBeNull();
});

test("the header switches languages and can restore the browser preference", async () => {
  languages.de = {
    name: "Deutsch",
    load: vi
      .fn(async () => ({
        dateLocale: de,
        messages: { navigation: { currentLanguage: "Sprache: {{language}}" } },
      }))
      .mockRejectedValueOnce(new Error("offline")),
  };
  await mountHeader();
  await act(async () => vi.dynamicImportSettled());
  const trigger = container.querySelector<HTMLButtonElement>(
    '.header_actions [role="combobox"]',
  )!;
  expect(trigger.getAttribute("aria-label")).toBe("Language: English");
  await act(async () => trigger.click());
  const options = () =>
    Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'));
  expect(options().map((item) => item.textContent)).toEqual([
    "Use browser language",
    "English",
    "Deutsch",
  ]);
  await act(async () => options()[2].click());
  expect(trigger.getAttribute("aria-label")).toBe("Language: English");
  expect(localStorage.getItem("waxblock.language")).toBeNull();
  await act(async () => trigger.click());
  await act(async () => options()[2].click());
  expect(trigger.getAttribute("aria-label")).toBe("Sprache: Deutsch");
  await act(async () => trigger.click());
  expect(options()[2].getAttribute("aria-selected")).toBe("true");
  await act(async () => options()[0].click());
  expect(localStorage.getItem("waxblock.language")).toBeNull();
  expect(trigger.getAttribute("aria-label")).toBe("Language: English");
});

test("saved account controls have names and Escape returns to Login", async () => {
  await mountHeader();
  await act(async () => vi.dynamicImportSettled());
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
  await mountHeader();
  const more = container.querySelector<HTMLButtonElement>("nav button")!;
  const menu = document.getElementById(more.getAttribute("aria-controls")!)!;
  expect(menu.hidden).toBe(true);
  await act(async () => more.click());
  expect(menu.hidden).toBe(false);
  expect(
    Array.from(menu.querySelectorAll("h3"), (heading) => heading.textContent),
  ).toEqual(["Explore", "Analytics", "Tools", "Governance"]);
  expect(menu.querySelector('a[href="/transactions"]')?.textContent).toContain(
    "Transactions",
  );
  const analytics = menu.querySelector('a[href="/analytics"]');
  expect(menu.querySelector('a[href="/#guilds"]')?.textContent).toContain(
    "Guilds",
  );
  expect(
    menu
      .querySelector('a[href="/namebids"]')
      ?.closest("section")
      ?.querySelector("h3")?.textContent,
  ).toBe("Explore");
  expect(analytics?.textContent).toContain("Network analytics");
  expect(analytics?.closest("section")?.querySelector("h3")?.textContent).toBe(
    "Analytics",
  );
  expect(
    menu
      .querySelector('a[href="/resources"]')
      ?.closest("section")
      ?.querySelector("h3")?.textContent,
  ).toBe("Tools");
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
