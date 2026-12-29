// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";

import config from "../../../app/config";
import { getPriceHistory } from "../price-history";
import LatestActivity from "./latest-activity";

const end = Date.parse("2026-12-27T16:15:00Z");
const hour = 3_600_000;
const day = 24 * hour;

function history(days: number, step: number, startPrice: number) {
  const prices: [number, number][] = Array.from(
    { length: (days * day) / step + 1 },
    (_, index) => [end - days * day + index * step, index ? 0.003 : startPrice],
  );
  return prices;
}

const mainnet = { ...config };
afterEach(() => {
  Object.assign(config, mainnet);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function mount(
  records: { ath?: { usd: number }; atl?: { usd: number } } = {},
) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(Date, "now").mockReturnValue(end);
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const client = new QueryClient();
  await act(async () => {
    root.render(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <LatestActivity
            activity={{
              connection: "Connected",
              statistics: {
                total_accounts: 100,
                market_data: {
                  ...records,
                  current_price: { usd: 0.00412345 },
                  price_change_percentage_24h: -3,
                  market_cap: { usd: 555 },
                },
              },
            }}
          />
        </QueryClientProvider>
      </MemoryRouter>,
    );
  });
  await act(async () => {
    await vi.dynamicImportSettled();
  });
  return {
    container,
    async cleanup() {
      await act(async () => root.unmount());
      client.clear();
      container.remove();
    },
  };
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

test("converts either amount and preserves the edited side when the chart quote changes", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ prices: history(1, 5 * 60_000, 0.0025) }),
      )
      .mockResolvedValueOnce(
        Response.json({
          prices: history(7, hour, 0.004).map(([time]) => [
            time,
            0.00301959522349084,
          ]),
        }),
      ),
  );
  const { container, cleanup } = await mount();
  try {
    await settle();
    const [wax, usd] = container.querySelectorAll<HTMLInputElement>(
      ".price-converter input",
    );
    const edit = (field: HTMLInputElement, value: string) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        ).set.call(field, value);
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
    expect(wax.value).toBe("1");
    expect(usd.value).toBe("0.003");
    await edit(wax, "12,5");
    expect(usd.value).toBe("0.0375");
    await edit(usd, "1.00");
    expect(wax.value).toBe("333.33333333");
    await act(async () =>
      container
        .querySelectorAll<HTMLButtonElement>(".price-ranges button")[1]
        .click(),
    );
    await settle();
    expect(usd.value).toBe("1.00");
    expect(wax.value).toBe("331.17021521");
    await edit(wax, "1");
    expect(usd.value).toBe("0.0030196");
    await edit(wax, "0.00000001");
    expect(usd.value).toBe("0.0000000000302");
    await edit(usd, "");
    expect(wax.value).toBe("");
  } finally {
    await cleanup();
  }
});

test("shows API all-time prices even without chart history", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Offline")));
  const { container, cleanup } = await mount({
    ath: { usd: 2.77 },
    atl: { usd: 0.00123 },
  });
  try {
    await settle();
    expect(container.querySelector(".price-extremes").textContent).toBe(
      "All-time high$2.770000All-time low$0.001230",
    );
  } finally {
    await cleanup();
  }
});

test("plots only timestamped USD quotes and caches each selected range", async () => {
  const prices = history(1, 5 * 60_000, 0.0025);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        prices: [
          null,
          [end + 1_000, 99],
          ...prices.reverse(),
          [end + 1_000, 0.003125],
          [end + 1_000, 0],
          [end + hour, 200],
          [end / 1000, 500],
        ],
        market_caps: [[end, 100_000]],
      }),
    )
    .mockResolvedValueOnce(Response.json({ prices: history(7, hour, 0.004) }));
  vi.stubGlobal("fetch", fetch);
  const { container, cleanup } = await mount();
  try {
    await settle();
    const [daily, weekly] = container.querySelectorAll<HTMLButtonElement>(
      ".price-ranges button",
    );
    const extremes = () =>
      Array.from(
        container.querySelectorAll(".price-extremes > div"),
        (row) => row.textContent,
      );
    expect(extremes()).toEqual(["24H high$0.003125", "24H low$0.002500"]);
    const change = () =>
      container.querySelector(".price-quote bdi").textContent;
    expect(container.querySelector(".price-quote strong").textContent).toBe(
      "$0.003125",
    );
    expect(change()).toBe("+25.00% · 24H");
    expect(container.querySelector(".price-pair")?.getAttribute("href")).toBe(
      "/tokens/WAX-wax-eosio.token#pools",
    );
    const chart = container.querySelector(".home-price .home-trend svg");
    chart.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Home", bubbles: true }),
    );
    const tooltip = container.querySelector(".ts-chart-tooltip");
    expect(tooltip.textContent).toContain("Dec 26, 2026 16:15 UTC");
    expect(tooltip.textContent).toContain("$0.002500");
    await act(async () => weekly.click());
    await settle();
    expect(extremes()).toEqual(["24H high$0.003125", "24H low$0.002500"]);
    expect(weekly.getAttribute("aria-pressed")).toBe("true");
    expect(change()).toBe("-25.00% · 7D");
    expect(container.querySelector(".price-details").textContent).toContain(
      "Dec 20, 2026",
    );
    await act(async () => daily.click());
    expect(change()).toBe("+25.00% · 24H");
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(
      [1, 7].map(
        (days) =>
          "https://api.coingecko.com/api/v3/coins/wax/market_chart?vs_currency=usd&days=" +
          days,
      ),
    );
  } finally {
    await cleanup();
  }
});

test("keeps the socket quote on failure and accepts only WAXP history on retry", async () => {
  // The last available sample can be just over 30 minutes behind.
  const prices = history(1, 15 * 60_000, 0.003)
    .slice(0, -2)
    .map(([time, price]) => ({
      timestamp: time / 1000,
      price,
    }));
  prices[prices.length - 1].timestamp -= 6;
  const response = (symbol: string) =>
    Response.json({
      coins: { "coingecko:wax": { symbol, prices } },
    });
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("Offline"))
    .mockResolvedValueOnce(response("OTHER"))
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(response("WAXP"));
  vi.stubGlobal("fetch", fetch);
  const { container, cleanup } = await mount();
  try {
    await settle();
    expect(container.querySelector(".home-price .home-trend svg")).toBeNull();
    expect(container.querySelector(".price-quote strong").textContent).toBe(
      "$0.00412345",
    );
    expect(container.querySelector(".price-quote bdi").textContent).toBe(
      "-3.00% · 24H",
    );
    const retry = container.querySelector<HTMLButtonElement>(
      ".price-unavailable button",
    );
    await act(async () => retry.click());
    await settle();
    expect(
      container.querySelector(".home-price .home-trend svg"),
    ).not.toBeNull();
    expect(container.querySelector(".price-quote bdi").textContent).toBe(
      "0.00% · 24H",
    );
    expect(container.querySelector(".price-details").textContent).toContain(
      "Dec 27, 2026 15:44 UTC",
    );
    expect(container.textContent).toContain("Data by DefiLlama");
    expect(fetch.mock.lastCall[0]).toBe(
      "https://coins.llama.fi/chart/coingecko:wax?span=97&period=15m&searchWidth=30m",
    );
  } finally {
    await cleanup();
  }
});

const daily = history(1, 5 * 60_000, 0.003);
test.each([
  { issue: "partial", prices: daily.slice(60) },
  { issue: "gapped", prices: [daily[0], daily[daily.length - 1]] },
  {
    issue: "stale",
    prices: daily.map(([time, price]) => [time - hour, price]),
  },
])(
  "rejects $issue history when the backup is unavailable",
  async ({ prices }) => {
    vi.spyOn(Date, "now").mockReturnValue(end);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ prices }))
      .mockRejectedValueOnce(new Error("Backup unavailable"));
    vi.stubGlobal("fetch", fetch);
    await expect(
      getPriceHistory(1, new AbortController().signal),
    ).rejects.toThrow("Backup unavailable");
  },
);

test.each([
  { network_type: "testnet" },
  { network: "another" },
  { chain_id: "another-chain" },
  { token_symbol: "OTHER" },
])("does not request or display WAX quotes for %o", async (override) => {
  Object.assign(config, override);
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const { container, cleanup } = await mount();
  try {
    expect(fetch).not.toHaveBeenCalled();
    expect(container.querySelector(".home-price")).toBeNull();
    expect(container.textContent).not.toContain("$");
  } finally {
    await cleanup();
  }
});
