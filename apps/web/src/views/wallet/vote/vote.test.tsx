// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { onTestFinished, expect, test, vi } from "vitest";

import App from "../../../App";
import {
  WalletContext,
  type WalletContextType,
} from "../../../app/contexts/wallet-context";
import RecentActivity from "../../home/components/recent-activity";

vi.mock("react-helmet-async", () => ({ Helmet: () => null }));
vi.mock(
  "../../../app/config",
  async () => import("../../../app/config_mainnet"),
);
vi.mock("../../../layouts/default", async () => ({
  default: (await import("react-router")).Outlet,
}));
vi.mock("../../../app/services/apiManager", () => ({
  default: {
    getProxies: async () => proxies,
    getProducers: async () => ({ producers: [] }),
  },
}));

const proxies = Array.from({ length: 101 }, (_, i) => ({
  account: "proxy" + (i + 1),
  rank: i + 1,
  proxied_eos: 300,
  vote_count: 20,
  producer_count: 5,
}));

async function mount(path: string, element = <App />) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const router = createMemoryRouter([{ path: "*", element }], {
    initialEntries: [path],
  });
  const client = new QueryClient();
  client.setQueryData(["proxies"], proxies);
  client.setQueryData(["producers"], { producers: [] });
  const submitTransaction = vi.fn<WalletContextType["submitTransaction"]>();
  const wallet = {
    session: { actor: "alice", permission: "active" },
    walletAccount: {
      account: {
        account_name: "alice",
        voter_info: path.includes("proxies")
          ? { proxy: "proxy1" }
          : { producers: ["bob", "alan"] },
      },
    },
    submitTransaction,
  } as unknown as WalletContextType;
  onTestFinished(async () => {
    await act(async () => root.unmount());
    router.dispose();
    client.clear();
    container.remove();
    vi.unstubAllGlobals();
  });
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <WalletContext value={wallet}>
          <RouterProvider router={router} />
        </WalletContext>
      </QueryClientProvider>,
    ),
  );
  // The lazy wallet layout mounts before the selected tab starts loading.
  await act(async () => vi.dynamicImportSettled());
  await act(async () => vi.dynamicImportSettled());
  const click = (selector: string) =>
    act(async () => container.querySelector<HTMLElement>(selector)!.click());
  return { container, router, submitTransaction, click };
}

test.each(["/vote", "/vote/producers", "/vote/proxies"])(
  "%s replaces the legacy URL and preserves the query and fragment",
  async (path) => {
    const { container, router } = await mount(path + "?network=wax#details");
    expect(router.state.historyAction).toBe("REPLACE");
    expect(router.state.location).toMatchObject({
      pathname: "/wallet" + path,
      search: "?network=wax",
      hash: "#details",
    });
    const tab = path.endsWith("proxies") ? "proxies" : "producers";
    expect(container.querySelector("#" + tab + " table")).toBeTruthy();
  },
);

test("the home proxy list expands without wallet controls", async () => {
  const { container, click } = await mount("/#proxies", <RecentActivity />);
  expect(container.querySelectorAll("tbody tr")).toHaveLength(100);
  expect(container.querySelectorAll("th")).toHaveLength(5);
  expect(container.querySelector('input[type="radio"]')).toBeNull();
  await click(".more_btn");
  expect(container.querySelectorAll("tbody tr")).toHaveLength(101);
  expect(container.querySelector('a[href="/account/proxy101"]')).toBeTruthy();
  expect(container.querySelector(".more_btn")).toBeNull();
});

test("producer voting sends the sorted accounts and clears the proxy", async () => {
  const { click, submitTransaction } = await mount("/wallet/vote");
  await click("#producers .side_btn");
  expect(submitTransaction).toHaveBeenCalledExactlyOnceWith({
    type: "voteproducer",
    actions: [
      {
        account: "eosio",
        name: "voteproducer",
        data: { voter: "alice", proxy: "", producers: ["alan", "bob"] },
      },
    ],
  });
});

test("a wallet vote uses the proxy selected from the next page", async () => {
  const { container, click, submitTransaction } = await mount(
    "/wallet/vote/proxies",
  );
  expect(container.querySelector<HTMLInputElement>("#proxy1")?.checked).toBe(
    true,
  );
  await click(".proxies_inner .more_btn");
  await click("#proxy101");
  expect(container.querySelector("#proxies h3")?.textContent).toContain(
    "proxy101",
  );
  await click("#proxies .side_btn");
  expect(submitTransaction).toHaveBeenCalledExactlyOnceWith({
    type: "voteproducer",
    actions: [
      {
        account: "eosio",
        name: "voteproducer",
        data: { voter: "alice", proxy: "proxy101", producers: [] },
      },
    ],
  });
});
