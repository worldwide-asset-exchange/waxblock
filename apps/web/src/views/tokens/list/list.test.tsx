// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import config from "../../../app/config";
import TokensList from "./list";

vi.mock("../../../app/hooks/useTokenLogos", () => ({
  default: () => () => [],
}));

const systemToken = {
  rank: 102,
  symbol: "WAX",
  account: "eosio.token",
  key: "WAX-wax-eosio.token",
  metadata: { name: "WAX" },
  marketdata: {
    marketcap_usd: 1,
    price_usd: 1,
    change_24hr: 0,
    volume_24hr_usd: 0,
  },
  supply: { circulating: 1, precision: 8 },
};
const otherTokens = Array.from({ length: 101 }, (_, i) => ({
  ...systemToken,
  rank: i + 1,
  symbol: i === 0 ? "WAX" : `TOKEN${i}`,
  account: `contract${i}`,
  key: `TOKEN${i}-wax-contract${i}`,
  metadata: { name: `Token ${i}` },
  marketdata: { ...systemToken.marketdata, volume_24hr_usd: 2000 },
}));
const tokens = [...otherTokens, systemToken];
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;
const rows = () =>
  [
    ...container.querySelectorAll<HTMLTableRowElement>(".token_sec table tr"),
  ].filter((row) => row.cells[0]?.tagName === "TD");

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(["tokens"], tokens);
  client.setQueryData(["tokens_stats"], {
    token_price_usd: 1,
    market_cap_usd: 1,
    tokens_market_cap_usd: 1,
    token_tokens_market_cap_usd: 2,
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <TokensList />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  client.clear();
  vi.unstubAllGlobals();
});

test("ends the token list at the contract on desktop and mobile", () => {
  const header = container.querySelector("thead th:last-child");
  expect(header?.getAttribute("aria-label")).toBe("Contract");
  expect(rows()[0].lastElementChild?.getAttribute("data-label")).toBe(
    "Contract",
  );
});

test("puts the low-volume system token first before pagination without mutating cached order", () => {
  expect(container.querySelectorAll(".token_sec table")).toHaveLength(1);
  const displayed = rows();
  expect(displayed).toHaveLength(100);
  expect(
    displayed[0].querySelector('a[href="/tokens/WAX-wax-eosio.token"]'),
  ).not.toBeNull();
  expect(displayed[0].cells[0].textContent).toBe("1");
  expect(
    displayed[1].querySelector('a[href="/account/contract0"]'),
  ).not.toBeNull();
  expect(displayed.map((row) => row.cells[0].textContent)).toEqual(
    Array.from({ length: 100 }, (_, i) => String(i + 1)),
  );
  expect(
    container.querySelectorAll('a[href="/tokens/WAX-wax-eosio.token"]'),
  ).toHaveLength(1);
  expect(client.getQueryData(["tokens"])).toBe(tokens);
  expect(tokens[tokens.length - 1]).toBe(systemToken);
  for (const image of container.querySelectorAll(
    ".token_sec .token-identity img",
  )) {
    expect(image.getAttribute("width")).toBe("30");
    expect(image.getAttribute("height")).toBe("30");
  }
});

test("keeps page boundaries and row numbers correct without repeating the system token", async () => {
  const pageTwo = [...container.querySelectorAll(".pagination button")].find(
    (button) => button.textContent === "2",
  )!;
  await act(async () => (pageTwo as HTMLButtonElement).click());
  expect(rows()).toHaveLength(2);
  expect(rows().map((row) => row.cells[0].textContent)).toEqual(["101", "102"]);
  expect(
    container.querySelector('a[href="/tokens/WAX-wax-eosio.token"]'),
  ).toBeNull();
});

test("continues to respect searches that exclude the system token", async () => {
  const input = container.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, "TOKEN50");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(rows()).toHaveLength(1);
  expect(
    container.querySelector(".token-summary div:last-child dd")?.textContent,
  ).toBe("$102.00");
  expect(
    rows()[0].querySelector('a[href="/account/contract50"]'),
  ).not.toBeNull();
  expect(
    container.querySelector('a[href="/tokens/WAX-wax-eosio.token"]'),
  ).toBeNull();
});

test("derives totals from the whole list across legacy and corrected provider snapshots", async () => {
  const wax = {
    ...systemToken,
    marketdata: {
      ...systemToken.marketdata,
      price_usd: 0.00304364,
      marketcap_usd: 100,
    },
    pairs: [],
  };
  const sameSymbol = {
    ...otherTokens[0],
    marketdata: {
      marketcap_usd: 20,
      volume_24hr_usd: 1000,
      price_usd: 0,
      change_24hr: 0,
    },
  };
  const thin = {
    ...otherTokens[1],
    marketdata: {
      marketcap_usd: 1e12,
      volume_24hr_usd: 999.99,
      price_usd: 0.000000013,
    },
  };
  const missing = {
    ...otherTokens[2],
    metadata: null,
    marketdata: null,
    supply: null,
  };
  const summary = () =>
    [...container.querySelectorAll(".token-summary dd")].map(
      (cell) => cell.textContent,
    );

  for (const subtotal of [1e12 + 120, 1e12 + 20]) {
    await act(async () => {
      client.setQueryData(["tokens"], [sameSymbol, missing, thin, wax]);
      client.setQueryData(["tokens_stats"], {
        token_price_usd: 0.003,
        market_cap_usd: 95,
        tokens_market_cap_usd: subtotal,
        token_tokens_market_cap_usd: subtotal + 95,
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(summary()).toEqual(["$0.003", "$95.00", "$20.00", "$115.00"]);
    expect(container.querySelector(".token-summary .token-note")).toBeNull();
  }

  const [system, other, lowVolume, unknown] = rows();
  expect(system.cells[3].textContent).toBe(summary()[0]);
  expect(system.cells[5].textContent).toBe("—");
  expect(other.cells[3].textContent).toBe("$0.00");
  expect(other.cells[4].textContent).toBe("0.00%");
  expect(other.cells[4].querySelector(".token-gain, .token-loss")).toBeNull();
  expect(unknown.cells[3].textContent).toBe("—");
  expect(unknown.cells[4].textContent).toBe("—");
  expect(lowVolume.cells[2].querySelector(".token-warning")).toBeNull();
  expect(lowVolume.cells[3].textContent).toBe("$0.000000013");

  await select("Sort tokens by", "cap");
  expect(rows().map((row) => row.cells[7].textContent)).toEqual([
    "contract1",
    "eosio.token",
    "contract0",
    "contract2",
  ]);
  await select("Filter tokens", "included");
  expect(rows().map((row) => row.cells[7].textContent)).toEqual([
    "eosio.token",
    "contract0",
  ]);
  await select("Filter tokens", "excluded");
  expect(rows().map((row) => row.cells[7].textContent)).toEqual([
    "contract1",
    "contract2",
  ]);

  await act(async () => {
    client.setQueryData(["tokens_stats"], {
      token_price_usd: 0,
      market_cap_usd: 0,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(summary()).toEqual(["$0.00304364", "$100.00", "$20.00", "$120.00"]);
  await act(async () => {
    client.setQueryData(
      ["tokens"],
      [
        sameSymbol,
        { ...wax, marketdata: { price_usd: 0, marketcap_usd: 0, price: 0 } },
      ],
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(summary()).toEqual(["\u2014", "\u2014", "$20.00", "\u2014"]);
  await act(async () => {
    client.setQueryData(["tokens"], [sameSymbol]);
    client.setQueryData(["tokens_stats"], { market_cap_usd: 80 });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(summary()).toEqual(["—", "$80.00", "$20.00", "$100.00"]);
});

async function select(label: string, value: string) {
  const select = container.querySelector<HTMLSelectElement>(
    `select[aria-label="${label}"]`,
  )!;
  await act(async () => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

test("sorts raw sub-cent quotes across pages, keeps missing values last and filters without changing totals", async () => {
  const listings = otherTokens.map((token, index) => ({
    ...token,
    marketdata: {
      ...token.marketdata,
      marketcap_usd: index + 1,
      price_usd: index === 0 ? null : index === 1 ? 0 : index * 1e-10,
    },
  }));
  await act(async () => {
    client.setQueryData(["tokens"], listings);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(rows()[0].cells[7].textContent).toBe("contract100");
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[aria-label="Next page"]')!
      .click(),
  );
  await select("Sort tokens by", "priceUsd");
  expect(rows()).toHaveLength(100);
  expect(rows()[0].cells[3].textContent).toBe("$0.00000001");
  expect(rows()[99].cells[3].textContent).toBe("$0.00");
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[aria-label="Sort ascending"]')!
      .click(),
  );
  expect(rows()[0].cells[3].textContent).toBe("$0.00");
  expect(rows()[1].cells[3].textContent).toBe("$0.0000000002");
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[aria-label="Next page"]')!
      .click(),
  );
  expect(rows()[0].cells[3].textContent).toBe("—");
  await select("Filter tokens", "unpriced");
  expect(rows()).toHaveLength(1);
  expect(rows()[0].cells[7].textContent).toBe("contract0");
  expect(
    container.querySelector(".token-summary div:last-child dd")?.textContent,
  ).toBe("$5,152.00");
  await select("Filter tokens", "priced");
  expect(rows()).toHaveLength(100);
  expect(rows()[0].cells[3].textContent).toBe("$0.00");
});

test("does not show cached mainnet listings or statistics on testnet", async () => {
  const original = config.network_type;
  try {
    config.network_type = "testnet";
    await act(async () => root.render(<TokensList />));
    expect(container.textContent).toContain("unavailable on testnet");
    expect(container.querySelector(".token-summary, table, input")).toBeNull();
  } finally {
    config.network_type = original;
  }
});

test("ranks active excluded tokens above idle caps and toggles column sorts independently", async () => {
  const idle = {
    ...otherTokens[0],
    marketdata: { marketcap_usd: 1e12, volume_24hr_usd: 0 },
  };
  const active = {
    ...otherTokens[1],
    marketdata: { marketcap_usd: 20, volume_24hr_usd: 40 },
  };
  await act(async () => {
    client.setQueryData(["tokens"], [idle, active, systemToken]);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const contracts = () => rows().map((row) => row.cells[7].textContent);
  expect(contracts()).toEqual(["eosio.token", "contract1", "contract0"]);
  const cap = container.querySelector<HTMLButtonElement>(
    'th button[aria-label="Market cap"]',
  )!;
  await act(async () => cap.click());
  expect(contracts()).toEqual(["contract0", "contract1", "eosio.token"]);
  expect(cap.parentElement?.getAttribute("aria-sort")).toBe("descending");
  await act(async () => cap.click());
  expect(contracts()).toEqual(["eosio.token", "contract1", "contract0"]);
  expect(cap.parentElement?.getAttribute("aria-sort")).toBe("ascending");
});
