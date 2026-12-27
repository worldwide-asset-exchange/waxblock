// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import config from "../../app/config";
import {
  WalletContext,
  type WalletContextType,
} from "../../app/contexts/wallet-context";
import FetchManager from "../../app/services/fetchManager";
import type { NftRow } from "../../app/utilities/nft";
import NftAssets from "../account/components/nft-assets";
import Nft from "./nft";

vi.mock("react-helmet-async", () => ({ Helmet: () => null }));
vi.mock("../../app/services/fetchManager", () => ({
  default: { get: vi.fn() },
}));

const get = vi.mocked(FetchManager.get);
const endpoints = config.endpoints.nfts;
const originalSimple = endpoints.simpleassets;
const atomic: NftRow = {
  contract: "atomicassets",
  asset_id: "9007199254740993",
  name: "Founder's pass",
  owner: "alice",
  collection: { collection_name: "passes", author: "issuer" },
  template: {
    template_id: "25",
    immutable_data: { rarity: "Rare" },
    mutable_data: { used: true, level: 1 },
  },
  immutable_data: { edition: 0 },
  mutable_data: { used: false, traits: { levels: [0, 2] } },
  template_mint: "9",
  minted_at_time: "1750000000000",
  minted_at_block: "4321",
  is_transferable: false,
  is_burnable: true,
};
const simple: NftRow = {
  assetId: 123,
  owner: "alice",
  author: "bob",
  category: "Art & more",
  idata: { name: "Signed print" },
  mdata: { signed: true },
};
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;
let router: ReturnType<typeof createMemoryRouter>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  endpoints.simpleassets = null;
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(async () => {
  await act(async () => root.unmount());
  router.dispose();
  container.remove();
  client.clear();
  endpoints.simpleassets = originalSimple;
  vi.useRealTimers();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

async function render(path: string, tokenPrice?: number) {
  router = createMemoryRouter(
    [
      { path: "/account/:account", element: <NftAssets /> },
      { path: "/nft/:assetType/:assetId", element: <Nft /> },
      { path: "/nft", element: <Nft /> },
    ],
    { initialEntries: [path] },
  );
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <WalletContext value={{ tokenPrice } as WalletContextType}>
          <RouterProvider router={router} />
        </WalletContext>
      </QueryClientProvider>,
    ),
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
}

const cards = () => container.querySelectorAll(".nft-grid > li");
const fact = (label: string) =>
  [...container.querySelectorAll("dt")].find((dt) => dt.textContent === label)
    ?.nextElementSibling?.textContent;
async function click(label: string) {
  const button = [...container.querySelectorAll("button")].find(
    (el) => (el.getAttribute("aria-label") || el.textContent) === label,
  );
  await act(async () => button!.click());
}

const options = () => [
  ...document.querySelectorAll<HTMLElement>('[role="option"]'),
];

async function searchCollections(value: string) {
  const input = document.querySelector<HTMLInputElement>(
    'input[aria-label="Search collections"]',
  )!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

test("pages without accumulating cards, combines collections and resets the page without losing account settings", async () => {
  endpoints.simpleassets = "https://simple.example";
  const rows = Array.from({ length: 25 }, (_, i) => ({
    ...atomic,
    asset_id: String(i + 1),
  }));
  get
    .mockResolvedValueOnce({ data: rows })
    .mockResolvedValueOnce({ results: [simple], extra: { total: 2 } })
    .mockRejectedValueOnce(new Error("Pricing unavailable"));
  await render("/account/alice?nodeUrl=local#nft-assets");
  expect(cards()).toHaveLength(24);
  expect(container.textContent).not.toContain("Estimated Value");
  expect(container.textContent).toContain("Loaded 26 of 27 NFTs");
  await click("Next page");
  expect(cards()).toHaveLength(2);
  expect(
    cards()[0].querySelector('a[href="/nft/atomicassets/25"]'),
  ).toBeTruthy();
  expect(
    cards()[1].querySelector('a[href="/nft/simpleassets/123"]'),
  ).toBeTruthy();
  expect(router.state.location.search).toContain("nftPage=2");
  expect(cards()[0].textContent).not.toContain("Author");
  expect(cards()[1].textContent).toContain("Author: bob");
  expect(options()).toHaveLength(0);
  await click("All collections");
  expect(options().map((option) => option.textContent)).toEqual([
    "passes (25)",
    "Art & more (1)",
  ]);
  await searchCollections("missing");
  expect(document.body.textContent).toContain("No matching collections.");
  await searchCollections("ART");
  expect(options().map((option) => option.textContent)).toEqual([
    "Art & more (1)",
  ]);
  await act(async () => options()[0].click());
  expect(cards()).toHaveLength(1);
  expect(cards()[0].textContent).toContain("Signed print");
  expect(router.state.location).toMatchObject({
    hash: "#nft-assets",
    search: "?nodeUrl=local&nftCollection=Art+%26+more",
  });
  await act(async () => options()[0].click());
  expect(container.textContent).toContain("Showing 1–24 of 26 NFTs");
  expect(
    document.querySelectorAll('[role="option"][aria-selected="true"]'),
  ).toHaveLength(2);
  await act(async () => options()[1].click());
  expect(router.state.location.search).toBe(
    "?nodeUrl=local&nftCollection=passes",
  );
  await click("Reset filters");
  expect(router.state.location.search).toBe("?nodeUrl=local");
  expect(get).toHaveBeenCalledTimes(3);
});

test("estimates matching AtomicAssets once per collection across pages and sorts equal counts by name", async () => {
  const holdings = Array.from({ length: 25 }, (_, i) => ({
    ...atomic,
    asset_id: String(i + 1),
  }));
  const price = {
    token_contract: "eosio.token",
    token_symbol: "WAX",
    token_precision: 8,
    suggested_median: "1250000000",
  };
  get
    .mockResolvedValueOnce({
      data: [
        ...holdings,
        {
          ...atomic,
          asset_id: "26",
          collection: { collection_name: "posters" },
        },
        { ...atomic, asset_id: "27", collection: { collection_name: "art" } },
      ],
    })
    .mockResolvedValueOnce({
      data: {
        collections: [
          { collection: { collection_name: "passes" }, prices: [price] },
          {
            collection: { collection_name: "posters" },
            prices: [{ ...price, suggested_median: "250000000" }],
          },
          {
            collection: { collection_name: "art" },
            prices: [{ ...price, token_contract: "other.token" }],
          },
        ],
      },
    });
  await render("/account/alice#nft-assets", 0.1);
  expect(container.textContent).toContain("15 WAX ($1.50)");
  await click("All collections");
  expect(options().map((option) => option.textContent)).toEqual([
    "passes (25)",
    "art (1)",
    "posters (1)",
  ]);
  await act(async () => options()[0].click());
  expect(container.textContent).toContain("12.5 WAX ($1.25)");
  await act(async () => options()[2].click());
  expect(container.textContent).toContain("15 WAX ($1.50)");
  expect(get).toHaveBeenCalledTimes(2);
});

test("restores a collection link, clamps stale pages and lets the user clear an unmatched filter", async () => {
  get.mockResolvedValueOnce({
    data: [
      atomic,
      { contract: "atomicassets", asset_id: "3", template_mint: 0 },
    ],
  });
  await render("/account/alice?nftCollection=passes&nftPage=99#nft-assets");
  expect(cards()).toHaveLength(1);
  await act(async () => {
    await router.navigate("/account/alice?nftCollection=gone#nft-assets");
  });
  expect(container.textContent).toContain("No NFTs match");
  await click("gone");
  await act(async () => options()[0].click());
  expect(router.state.location.search).toBe("?nftCollection=passes");
  await click("Reset filters");
  expect(cards()).toHaveLength(2);
  expect(cards()[0].textContent).toContain("#9");
  expect(cards()[0].textContent).not.toContain(atomic.asset_id);
  expect(cards()[1].textContent).not.toContain("#");
  expect(
    cards()[1].querySelector('strong a[href="/nft/atomicassets/3"]')
      ?.textContent,
  ).toBe("Unnamed NFT");
});

test("loads images lazily and falls back from failed images to on-demand video and then a static placeholder", async () => {
  get.mockResolvedValueOnce({
    data: [
      {
        ...atomic,
        data: {
          img: "https://media.example/a.png",
          video: "https://media.example/a.mp4",
        },
      },
    ],
  });
  await render("/account/alice#nft-assets");
  const image = container.querySelector("img")!;
  expect(image.getAttribute("loading")).toBe("lazy");
  expect(container.querySelector("video")).toBeNull();
  await act(async () => {
    image.dispatchEvent(new Event("error"));
  });
  const video = container.querySelector("video")!;
  expect(video.getAttribute("preload")).toBe("none");
  expect(video.closest("a")).toBeNull();
  await act(async () => {
    video.dispatchEvent(new Event("error"));
  });
  expect(container.querySelector("img,video")).toBeNull();
  expect(container.textContent).toContain("Media unavailable");
});

test("keeps exact IDs, mint and owner links, flags and all attribute sources on AtomicAssets details", async () => {
  get.mockResolvedValueOnce({ data: atomic });
  await render("/nft/atomicassets/" + atomic.asset_id);
  expect(fact("Asset ID")).toBe(atomic.asset_id);
  expect(fact("Author")).toBeUndefined();
  expect(fact("Template mint")).toBe("#9");
  expect(fact("Minted")).toBe("Jun 15 2025, 15:06:40 UTC");
  for (const href of [
    "/block/4321",
    "/account/alice",
    "/account/alice?nftCollection=passes#nft-assets",
  ])
    expect(container.querySelector(`a[href="${href}"]`)).toBeTruthy();
  expect(container.textContent).toContain("Burnable");
  expect(container.textContent).not.toContain("Transferable");
  expect(fact("rarity")).toBe("Rare");
  expect(fact("edition")).toBe("0");
  expect(fact("level")).toBe("1");
  expect(fact("used")).toBe("false");
  expect(JSON.parse(fact("traits")!)).toEqual({ levels: [0, 2] });
});

test("shows the burn account instead of ownership or active permissions for a burned NFT", async () => {
  get.mockResolvedValueOnce({
    data: {
      ...atomic,
      owner: null,
      burned_by_account: "blend.nefty",
      is_transferable: true,
    },
  });
  await render("/nft/atomicassets/" + atomic.asset_id);
  expect(fact("Burned by")).toBe("blend.nefty");
  expect(
    container.querySelector('a[href="/account/blend.nefty"]'),
  ).toBeTruthy();
  expect(fact("Owner")).toBeUndefined();
  expect(container.textContent).not.toMatch(/Transferable|Burnable/);
});

test("uses SimpleAssets categories and both kinds of data without inventing AtomicAssets fields or rendering unsafe media", async () => {
  endpoints.simpleassets = "https://simple.example";
  get.mockResolvedValueOnce({
    ...simple,
    idata: {
      ...simple.idata,
      img: "javascript:alert(1)",
      video: { url: "invalid" },
    },
  });
  await render("/nft/simpleassets/123");
  expect(container.querySelector("h1")?.textContent).toBe("Signed print");
  expect(fact("signed")).toBe("true");
  expect(fact("Author")).toBe("bob");
  expect(fact("Template ID")).toBeUndefined();
  expect(container.querySelector("img, video, .nft-badges")).toBeNull();
  expect(
    container.querySelector(
      'a[href="/account/alice?nftCollection=Art+%26+more#nft-assets"]',
    ),
  ).toBeTruthy();
});

test.each([
  "/nft",
  "/nft/unknown/1",
  "/nft/atomicassets/bad",
  "/nft/simpleassets/123",
])(
  "does not request missing, invalid or unconfigured assets at %s",
  async (path) => {
    await render(path);
    expect(get).not.toHaveBeenCalled();
    expect(container.textContent).toMatch(/not found|unavailable/);
  },
);

test("allows retry for a missing endpoint but not for an explicit missing asset", async () => {
  get.mockRejectedValueOnce({ data: { status: 404 } }).mockRejectedValueOnce({
    data: { status: 416, success: false, message: "Asset not found" },
  });
  await render("/nft/atomicassets/1");
  expect(container.querySelector('[role="alert"]')).toBeTruthy();
  await click("Retry");
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
  expect(container.textContent).toContain("NFT not found");
  expect(container.querySelector('button, [role="alert"]')).toBeNull();
});
