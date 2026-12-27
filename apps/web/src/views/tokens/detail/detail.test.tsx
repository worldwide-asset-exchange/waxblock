// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import config from "../../../app/config";
import TokensDetail from "./detail";

vi.mock("../../../app/hooks/useTokenLogos", () => ({
  default: () => (contract: string, symbol: string) => [
    `/${contract}-${symbol}.png`,
  ],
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
  await render(null, waxKey);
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
  client.setQueryData(["tokens_holdersCount", key], 1200);
  await render({
    ...token,
    supply: { circulating: 100 },
    marketdata: { price_usd: 0.00304364, change_24hr: 0, volume_24hr_usd: 0 },
    pairs: [
      { id: "TEST_WAX", exchange: "Alcor", quote: { price_usd: 0.00304364 } },
    ],
  });
  expect(container.querySelector(".token-quote strong")?.textContent).toBe(
    "$0.00304364",
  );
  expect(container.querySelector(".token-quote .token-gain")).toBeNull();
  expect(
    container.querySelector(".token-pairs td[data-label=Price]")?.textContent,
  ).toBe("$0.00304364");
  expect(
    container.querySelector(".token-pairs td:last-child")?.textContent,
  ).toBe("—");
  expect(container.querySelector(".token-note")).toBeNull();
  expect(container.querySelector(".token-holders")).toBeNull();
  await act(async () =>
    container
      .querySelector<HTMLAnchorElement>('a[href$="#topHolders"]')!
      .click(),
  );
  const bars = container.querySelectorAll(".holder-distribution li");
  expect(bars).toHaveLength(11);
  expect(bars[0].querySelector("a")?.getAttribute("href")).toBe(
    "/account/largest",
  );
  expect(bars[10].textContent).toBe("Remaining supply65.96%");
  expect(container.querySelector(".holder-coverage")?.textContent).toBe(
    "The 500 ranked accounts in this sample hold 34.53% of the full issued supply of 100 TEST.",
  );
  const concentration = () =>
    [...container.querySelectorAll(".holder-concentration > div")].map(
      (group) => [
        group.querySelector("dt")?.textContent,
        group.querySelector("strong")?.textContent,
        group.querySelector("bdi")?.textContent,
      ],
    );
  const initial = concentration();
  expect(initial).toEqual([
    ["Top 1 account", "25.01%", "25.005 TEST"],
    ["Top 10 accounts", "34.04%", "34.041 TEST"],
    ["Top 100 accounts", "34.13%", "34.131 TEST"],
  ]);
  const rows = () =>
    container.querySelectorAll<HTMLTableRowElement>(".token-holders tbody tr");
  expect(rows()).toHaveLength(25);
  const lastPage = [
    ...container.querySelectorAll<HTMLButtonElement>(".pagination button"),
  ].find((button) => button.textContent === "20")!;
  await act(async () => lastPage.click());
  expect(rows()[24].cells[0].textContent).toBe("500");
  expect(rows()[24].cells[4].textContent).toBe("0.001%");
  expect(rows()[24].cells[3].textContent).toBe("$0.00000304364");
  const input = container.querySelector("input[type=search]")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, "USER489");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(rows()).toHaveLength(1);
  expect(concentration()).toEqual(initial);
  expect(rows()[0].cells[0].textContent).toBe("500");
  expect(
    container.querySelector(".holder-distribution li:last-child")?.textContent,
  ).toBe("Remaining supply65.96%");
  expect(holders[0][0]).toBe("user0");
});

test("orders balances a unit apart, keeps a one-unit remainder and omits unsupported groups", async () => {
  client.setQueryData(["token_supply", token.symbol, token.account], {
    supply: "2000000000.00000002 TEST",
  });
  client.setQueryData(
    ["tokens_topHolders", key],
    [
      ["alice", "1000000000.00000000"],
      ["bob", "1000000000.00000001"],
    ],
  );
  await render({ ...token, supply: { circulating: 1, precision: 0 } });
  expect(container.querySelectorAll(".holder-concentration dt")).toHaveLength(
    1,
  );
  expect(
    container.querySelector(".holder-concentration bdi")?.textContent,
  ).toBe("1,000,000,000.00000001 TEST");
  expect(
    container.querySelector(".holder-distribution a")?.getAttribute("href"),
  ).toBe("/account/bob");
  expect(
    container.querySelector(".holder-distribution li:last-child")?.textContent,
  ).toBe("Remaining supply0.0000000000000005%");
});

test("rejects a sample exceeding issued supply by a single unit", async () => {
  client.setQueryData(["token_supply", token.symbol, token.account], {
    supply: "1000000000.00000000 TEST",
  });
  client.setQueryData(
    ["tokens_topHolders", key],
    [["alice", "1000000000.00000001"]],
  );
  await render(null);
  expect(
    container.querySelector(".holder-concentration, .holder-distribution"),
  ).toBeNull();
  expect(
    container.querySelector(".token-holders td:last-child")?.textContent,
  ).toBe("—");
});

test("does not borrow supply or prices from a different contract or symbol", async () => {
  client.setQueryData(["token_supply", token.symbol, token.account], {
    supply: "1.000 OTHER",
  });
  await render({
    ...token,
    account: "other.token",
    supply: { circulating: 100 },
    marketdata: { price_usd: 1 },
  });
  expect(
    container.querySelector(".holder-concentration, .holder-distribution"),
  ).toBeNull();
  expect(
    container.querySelector(".token-holders td:nth-child(4)")?.textContent,
  ).toBe("—");
  expect(
    container.querySelector(".token-holders a")?.getAttribute("href"),
  ).toBe("/account/alice");
});

test.each([null, "0.1", "invalid", -1])(
  "keeps missing or invalid whole-token balances (%s) distinct from zero",
  async (balance) => {
    client.setQueryData(
      ["tokens_topHolders", key],
      [
        ["alice", balance],
        ["bob", 0],
      ],
    );
    await render({ ...token, supply: { circulating: 10, precision: 0 } });
    expect(
      container.querySelector(".holder-concentration, .holder-distribution"),
    ).toBeNull();
    expect(
      [...container.querySelectorAll(".token-holders td:nth-child(3)")].map(
        (cell) => cell.textContent,
      ),
    ).toEqual(["—", "0"]);
  },
);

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

test.each([
  { data: [], message: "No holders reported." },
  { data: null, message: "Holder data unavailable." },
  { data: [null], message: "Holder data unavailable." },
  {
    data: [
      ["alice", "1"],
      ["alice", "2"],
    ],
    message: "Holder data unavailable.",
  },
  {
    data: Array.from({ length: 501 }, (_, i) => ["user" + i, 1]),
    message: "Holder data unavailable.",
  },
])(
  "distinguishes an empty holder list from unavailable results ($message)",
  async ({ data, message }) => {
    client.setQueryData(["tokens_topHolders", key], data);
    client.setQueryData(["tokens_holdersCount", key], null);
    await render(null);
    expect(container.querySelector("#topHolders")?.textContent).toContain(
      message,
    );
    expect(
      container.querySelector(".token-stats div:last-child dd")?.textContent,
    ).toBe("Unavailable");
    expect(container.textContent).toContain("Market data unavailable.");
    expect(
      container.querySelector(".holder-distribution, .token-holders"),
    ).toBeNull();
  },
);

test("keeps testnet chain amounts exact without using cached mainnet prices", async () => {
  const previous = {
    network: config.network,
    network_type: config.network_type,
  };
  const routeKey = "WAX-waxtest-eosio.token";
  try {
    Object.assign(config, { network: "waxtest", network_type: "testnet" });
    client.setQueryData(["tokens_stats"], {
      token_price_usd: 0.5,
      market_cap_usd: 500,
    });
    client.setQueryData(["token_supply", "WAX", "eosio.token"], {
      supply: "4753398227.51510201 WAX",
    });
    client.setQueryData(["tokens_holdersCount", routeKey], 1);
    client.setQueryData(
      ["tokens_topHolders", routeKey],
      [["alice", "1000000000.00000001"]],
    );
    await render({ marketdata: { price_usd: 1 } }, routeKey);
    expect(container.textContent).toContain(
      "Market data is unavailable on testnet",
    );
    expect(container.textContent).toContain("4,753,398,227.51510201 WAX");
    expect(
      container.querySelector(".token-holders td:nth-child(3)")?.textContent,
    ).toBe("1,000,000,000.00000001");
    expect(
      container.querySelector(".token-holders td:nth-child(4)")?.textContent,
    ).toBe("—");
    expect(container.querySelector(".token-quote strong")?.textContent).toBe(
      "—",
    );
  } finally {
    Object.assign(config, previous);
  }
});

test("corrects legacy Alcor volumes and preserves missing USD conversions", async () => {
  const listing = {
    ...token,
    marketdata: {
      price: 0.25,
      price_usd: 0.001,
      volume_24hr: 250000,
      volume_24hr_usd: 250,
      marketcap_usd: 100,
    },
    pairs: [
      {
        exchange: "Alcor",
        id: "TEST-test.token_WAX-eosio.token",
        pair_base: "TEST",
        pair_quote: "WAX",
        quote: { volume_quote_24hr: 990000, price: 0.25, price_usd: 0.001 },
      },
    ],
  };
  await render(listing);
  expect(
    container.querySelector(".token-pairs td:nth-child(3)")?.textContent,
  ).toBe("TEST / WAX");
  expect(container.querySelector(".token-pairs a")?.getAttribute("href")).toBe(
    "https://alcor.exchange/v/wax/spot/test-test.token_wax-eosio.token",
  );
  const volume = () =>
    container.querySelector(".token-pairs td:nth-child(4)")?.textContent;
  expect(volume()).toBe("$1,000.00990,000 TEST250,000 WAX");
  expect(
    container.querySelector(".token-pairs td[data-label=Price]")?.textContent,
  ).toBe("$0.0010.25 WAX");
  expect(container.querySelector(".token-overview .token-note")).toBeNull();
  await act(async () => {
    client.setQueryData(["tokens_detail", key], {
      ...listing,
      marketdata: {
        ...listing.marketdata,
        price_usd: 0,
        volume_24hr_usd: 0,
        marketcap_usd: 0,
      },
      pairs: [
        {
          ...listing.pairs[0],
          quote: { ...listing.pairs[0].quote, price_usd: 0 },
        },
      ],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(volume()).toBe("—990,000 TEST250,000 WAX");
  expect(
    container.querySelector(".token-pairs td:nth-child(5)")?.textContent,
  ).toBe("—0.25 WAX");
  expect(container.querySelector(".token-quote strong")?.textContent).toBe("—");
});

test("does not value untraded Alcor pairs or show failed supply lookups as issued zero", async () => {
  await render({
    ...token,
    supply: { circulating: 0, max: 0 },
    marketdata: {
      price: 0,
      price_usd: 0,
      volume_24hr: 0,
      volume_24hr_usd: 0,
      marketcap_usd: 0,
      change_24hr: 0,
    },
    pairs: [
      {
        exchange: "Alcor",
        pair_base: "TEST",
        pair_quote: "WAX",
        quote: {
          price: 0,
          price_usd: 0,
          volume_base_24hr: 0,
          volume_quote_24hr: 0,
        },
      },
    ],
  });
  expect(
    container.querySelector(".token-pairs td:nth-child(5)")?.textContent,
  ).toBe("—");
  expect(container.querySelector(".token-quote strong")?.textContent).toBe("—");
  expect(
    [...container.querySelectorAll(".token-stats dd")].map(
      (cell) => cell.textContent,
    ),
  ).toEqual(["—", "—", "$0.00", "—", "0 TEST", "0"]);
});

test("links the actual spot pair and paginates pools without valuing indicative balances", async () => {
  const pair = "usdt-wrap.alcor_test-test.token";
  await render({
    ...token,
    marketdata: {
      price_reliable: false,
      indicative_price_usd: 0.0004,
      volume_24hr_usd: 1234,
      tvl_usd: 325,
      marketcap_usd: 999,
    },
    pairs: [
      {
        id: pair,
        exchange: "Alcor",
        pair_base: "USDT",
        pair_quote: "TEST",
        quote: { price: 2500, volume_base_24hr_usd: 250 },
      },
    ],
    pools: Array.from({ length: 26 }, (_, id) => ({
      id,
      base: "TEST",
      baseContract: "test.token",
      baseReserve: "4295269.7634",
      quote: "USDT",
      quoteContract: "wrap.alcor",
      quoteReserve: "1234.0000",
      pair,
      active: true,
      fee: 0.3,
      tvl: 100,
      apr: id === 0 ? 8.1565 : null,
      volume: 0,
    })),
  });
  expect(container.querySelector(".token-quote strong")?.textContent).toBe(
    "≈$0.0004",
  );
  expect(container.querySelector(".token-note")?.textContent).toBe(
    "Unreliable price",
  );
  expect(container.querySelector(".token-stats dd")?.textContent).toBe("—");
  expect(container.querySelector(".token-stats")?.textContent).toContain(
    "$325.00",
  );
  const tabs = container.querySelectorAll<HTMLAnchorElement>(
    ".token-section-links a",
  );
  expect(Array.from(tabs, (tab) => tab.hash)).toEqual([
    "#pools",
    "#markets",
    "#topHolders",
  ]);
  expect(tabs[0].getAttribute("aria-current")).toBe("page");
  expect(container.querySelectorAll(".token-pools tbody tr")).toHaveLength(25);
  const firstPool = container.querySelector(".token-pools tbody tr")!;
  expect(
    [...firstPool.querySelectorAll("img")].map((img) =>
      img.getAttribute("src"),
    ),
  ).toEqual(["/test.token-TEST.png", "/wrap.alcor-USDT.png"]);
  expect(firstPool.querySelector(".pool-fee")?.textContent).toBe("0.30%");
  expect(firstPool.querySelector(".pool-reserves")?.textContent).toBe(
    "4.295M TEST + 1.234K USDT",
  );
  expect(firstPool.querySelector('[data-label="TVL"]')?.textContent).toBe(
    "$100.00",
  );
  expect(firstPool.querySelector('[data-label="APR"]')?.textContent).toBe(
    "8.16%",
  );
  expect(
    firstPool.nextElementSibling?.querySelector('[data-label="APR"]')
      ?.textContent,
  ).toBe("—");
  expect(container.querySelector(".token-pools a")?.getAttribute("href")).toBe(
    "https://alcor.exchange/v/wax/swap/" + pair,
  );
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[aria-label="Next page"]')!
      .click(),
  );
  expect(container.querySelector(".token-pools tbody td")?.textContent).toBe(
    "#25",
  );
  await act(async () => tabs[1].click());
  expect(container.querySelector(".token-pairs a")?.getAttribute("href")).toBe(
    "https://alcor.exchange/v/wax/spot/" + pair,
  );
  expect(
    container.querySelector(".token-pairs td[data-label=Pair]")?.textContent,
  ).toBe("USDT / TEST");
  await act(async () => tabs[2].click());
  expect(
    container.querySelector('.token-holders td[data-label="Est. value (USD)"]')
      ?.textContent,
  ).toBe("—");
});
