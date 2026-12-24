// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import TokensDetail from "./detail";

vi.mock("../../../app/hooks/useTokenLogos", () => ({
  default: () => () => [],
}));

const key = "TEST-wax-test.token";
const token = { symbol: "TEST", account: "test.token" };
let client: QueryClient;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(["token_supply", token.symbol, token.account], null);
  client.setQueryData(["tokens_holdersCount", key], 0);
  client.setQueryData(["tokens_topHolders", key], [["alice", "0.003"]]);
  container = document.createElement("div");
  root = createRoot(container);
});

async function render(detail: unknown, routeKey = key) {
  client.setQueryData(["tokens_detail", routeKey], detail);
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/tokens/" + routeKey]}>
          <Routes>
            <Route path="/tokens/:key" element={<TokensDetail />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
}

afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  vi.unstubAllGlobals();
});

test("uses the same WAX statistics as the list when a provider has no listing quote", async () => {
  const waxKey = "WAX-wax-eosio.token";
  client.setQueryData(["tokens_stats"], {
    token_price_usd: 0.003,
    market_cap_usd: 95,
  });
  client.setQueryData(["token_supply", "WAX", "eosio.token"], null);
  client.setQueryData(["tokens_holdersCount", waxKey], 0);
  client.setQueryData(["tokens_topHolders", waxKey], []);
  await render(
    {
      symbol: "WAX",
      account: "eosio.token",
      pairs: [],
      marketdata: { price_usd: 0, marketcap_usd: 0, price: 0 },
    },
    waxKey,
  );
  expect(container.querySelector(".token-quote strong").textContent).toBe(
    "$0.003",
  );
  expect(container.querySelector(".token-stats dd").textContent).toBe("$95.00");
});

test("ranks ten accounts against issued supply and retains every holder and the unrounded remainder", async () => {
  const holders = Array.from({ length: 500 }, (_, i) => [
    "user" + i,
    i < 490 ? "0.001" : "1.004",
  ]);
  holders[499] = ["largest", "25.005"];
  client.setQueryData(["tokens_topHolders", key], holders);
  await render({
    ...token,
    supply: { circulating: 100 },
    marketdata: { price_usd: 0.00304364, change_24hr: 0, volume_24hr_usd: 0 },
    pairs: [
      { id: "TEST_WAX", exchange: "Alcor", quote: { price_usd: 0.00304364 } },
    ],
  });
  const bars = container.querySelectorAll(".holder-distribution li");
  expect(bars).toHaveLength(11);
  expect(bars[0].querySelector("a")?.getAttribute("href")).toBe(
    "/account/largest",
  );
  expect(bars[10].textContent).toBe("Remaining supply65.96%");
  const rows = container.querySelectorAll<HTMLTableRowElement>(
    ".token-holders tbody tr",
  );
  expect(rows).toHaveLength(500);
  expect(rows[499].cells[4].textContent).toBe("0.001%");
  expect(rows[499].cells[3].textContent).toBe("$0.0000030436");
  expect(holders[0][0]).toBe("user0");
  expect(container.querySelector(".token-quote strong")?.textContent).toBe(
    "$0.0030436",
  );
  expect(container.querySelector(".token-quote .token-gain")).toBeNull();
  expect(
    container.querySelector(".token-pairs td[data-label=Price]")?.textContent,
  ).toBe("$0.0030436");
  expect(
    container.querySelector(".token-pairs td:last-child")?.textContent,
  ).toBe("—");
  expect(container.querySelector(".token-note")?.textContent).toContain(
    "Low volume",
  );
});

test("uses the chain supply without a market quote and handles a reported zero holder count", async () => {
  client.setQueryData(["token_supply", token.symbol, token.account], {
    supply: "1.000 TEST",
    max_supply: "2.000 TEST",
  });
  await render({
    ...token,
    supply: { precision: 0 },
    pairs: [],
    marketdata: {
      price: 0,
      price_usd: 0,
      volume_24hr_usd: 0,
      marketcap_usd: 0,
      change_24hr: 0,
    },
  });
  expect(container.querySelector(".token-stats small")?.textContent).toBe(
    "3 decimal places",
  );
  expect(container.querySelector(".token-quote strong")?.textContent).toBe("—");
  expect(
    container.querySelector(".token-stats div:last-child dd")?.textContent,
  ).toBe("0");
  expect(
    container.querySelector(".holder-distribution li:last-child")?.textContent,
  ).toContain("99.70%");
  expect(
    container.querySelector('.token-holders td[data-label="Est. value (USD)"]')
      ?.textContent,
  ).toBe("—");
});

test("retains zero token precision when only the provider reports it", async () => {
  await render({ ...token, supply: { circulating: 10, precision: 0 } });
  expect(container.querySelector(".token-stats small")?.textContent).toBe(
    "0 decimal places",
  );
});

test.each([undefined, 0, 0.001])(
  "does not imply a distribution for missing or inconsistent supply %s",
  async (circulating) => {
    await render({ ...token, supply: { circulating } });
    expect(container.querySelector(".holder-distribution")).toBeNull();
    expect(
      container.querySelector(".token-holders td:last-child")?.textContent,
    ).toBe("—");
    expect(container.querySelector(".token-holders a")?.textContent).toBe(
      "alice",
    );
    expect(container.textContent).not.toMatch(/NaN|Infinity|undefined/);
  },
);
