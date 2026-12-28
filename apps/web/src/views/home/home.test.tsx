// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { io, type Socket } from "socket.io-client";
import { afterEach, expect, test, vi } from "vitest";

import config from "../../app/config";
import { SocketContext } from "../../app/contexts/socket-context";
import FetchManager from "../../app/services/fetchManager";
import Home from "./home";

const loadExplorer = vi.hoisted(() => vi.fn());

vi.mock("./components/price-chart", () => ({
  default: () => <div aria-label="WAX / USD price history" />,
}));

vi.mock("./components/activity-chart", () => {
  loadExplorer();
  return {
    default: () => <div role="img" aria-label="Contract activity" />,
  };
});
vi.mock("../../app/components/blockchain/action/display-action-data", () => ({
  default: () => null,
}));
vi.mock("../../app/services/blockchainApiManager", () => ({ default: {} }));
vi.mock("../../app/services/fetchManager", () => ({
  default: { get: vi.fn() },
}));
vi.mock("../../app/services/apiManager", () => ({ default: {} }));
vi.mock("../../app/contexts/socket-provider", () => ({
  SocketContextProvider: ({ children }: { children: ReactNode }) => children,
}));

const mountHome = async (socket: Socket | null) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  client.setQueryData(["producers"], {
    producers: [{ rank: 1, owner: "guild" }],
  });
  const render = (provider: Socket | null) =>
    act(async () =>
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={client}>
            <SocketContext value={provider}>
              <Home />
            </SocketContext>
          </QueryClientProvider>
        </MemoryRouter>,
      ),
    );
  await render(socket);
  return {
    container,
    render,
    async cleanup() {
      await act(async () => root.unmount());
      client.clear();
      container.remove();
    },
  };
};

afterEach(() => {
  vi.mocked(FetchManager.get).mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("uses the configured Light API for missing accounts, caches the result and defers to a recovered provider", async () => {
  const socket = io({ autoConnect: false });
  socket.connected = true;
  const get = vi.mocked(FetchManager.get).mockResolvedValue("22270851");
  const { container, render, cleanup } = await mountHome(socket);
  const accounts = () =>
    Array.from(container.querySelectorAll("dt")).find(
      (dt) => dt.textContent === "Accounts",
    ).nextElementSibling.textContent;
  try {
    const [statistics] = socket.listeners("statistics");
    await act(async () =>
      statistics({ total_accounts: 902, total_accounts_change: 21 }),
    );
    expect(accounts()).toContain("902+21 (24h)");
    expect(get).not.toHaveBeenCalled();

    await act(async () => {
      statistics({ total_accounts: 0, total_accounts_change: 21 });
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(get).toHaveBeenCalledWith(
      config.endpoints.lightapi,
      expect.objectContaining({
        path: `/api/usercount/${config.network}`,
      }),
    );
    expect(accounts()).toBe((22270851).toLocaleString());

    await act(async () => statistics({}));
    expect(accounts()).toBe((22270851).toLocaleString());
    const replacement = io({ autoConnect: false });
    replacement.connected = true;
    await render(replacement);
    const [updated] = replacement.listeners("statistics");
    await act(async () => updated({ total_accounts: "905" }));
    expect(accounts()).toBe("905");
    await act(async () => updated({ market_data: {} }));
    expect(accounts()).toBe((22270851).toLocaleString());
    expect(get).toHaveBeenCalledOnce();
    await act(async () =>
      replacement.listeners("disconnect")[0]("transport close"),
    );
    expect(accounts()).toBe("—");
  } finally {
    await cleanup();
  }
});

test("never displays an invalid fallback total or derives a daily change from it", async () => {
  const socket = io({ autoConnect: false });
  socket.connected = true;
  vi.mocked(FetchManager.get).mockResolvedValue({ error: "unavailable" });
  const { container, cleanup } = await mountHome(socket);
  try {
    await act(async () =>
      socket.listeners("statistics")[0]({ total_accounts_change: 12 }),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const accounts = Array.from(container.querySelectorAll("dt")).find(
      (dt) => dt.textContent === "Accounts",
    );
    expect(accounts.nextElementSibling.textContent).toBe("—");
  } finally {
    await cleanup();
  }
});

test("loads the contract chart only when its section approaches the viewport", async () => {
  let reportIntersection: IntersectionObserverCallback;
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        reportIntersection = callback;
      }
      observe = observe;
      disconnect = disconnect;
    },
  );
  const socket = io({ autoConnect: false });
  socket.connected = true;
  const { container, cleanup } = await mountHome(socket);
  try {
    await act(async () => {
      socket.listeners("topPerSecondDapps")[0]({
        timestamp: "2026-01-01T00:00:00",
        data: [{ name: "contract", count: 1 }],
      });
    });
    expect(observe).toHaveBeenCalledOnce();
    expect(loadExplorer).not.toHaveBeenCalled();
    const toggle = container.querySelector<HTMLButtonElement>(".home-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(
      container
        .querySelector("#home-charts")
        .nextElementSibling.getAttribute("aria-label"),
    ).toBe("WAX / USD price history");
    await act(async () => toggle.click());
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    await act(async () => {
      reportIntersection(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        null,
      );
    });
    await act(async () => {
      await vi.waitFor(() => expect(loadExplorer).toHaveBeenCalledOnce());
    });
    expect(
      container.querySelector('[aria-label="Contract activity"]'),
    ).not.toBeNull();
    expect(disconnect).toHaveBeenCalled();
  } finally {
    await cleanup();
  }
});

test("ends loading when no provider connects and omits the transactions tab", async () => {
  vi.useFakeTimers();
  const { container, render, cleanup } = await mountHome(null);
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      await render(io({ autoConnect: false }));
      await act(async () => {
        vi.advanceTimersByTime(5_000);
      });
    }
    expect(container.textContent).toContain("Disconnected");
    await render(io({ autoConnect: false }));
    expect(container.textContent).toContain("Disconnected");
    expect(container.querySelector(".react-loading-skeleton")).toBeNull();
    expect(container.querySelector('a[href$="#transactions"]')).toBeNull();
  } finally {
    await cleanup();
  }
});

test("legacy providers can omit TPS while sending empty activity and new blocks", async () => {
  vi.useFakeTimers();
  const socket = io({ autoConnect: false });
  socket.connected = true;
  const { container, cleanup } = await mountHome(socket);
  try {
    await act(async () => {
      vi.advanceTimersByTime(14000);
      socket.listeners("chainInfo")[0]({ head_block_num: 105 });
      socket.listeners("statistics")[0]({ total_accounts: 902 });
      socket.listeners("topPerSecondDapps")[0]({
        timestamp: "2026-01-01T00:00:10",
        data: [],
      });
      vi.advanceTimersByTime(2000);
      container
        .querySelectorAll<HTMLButtonElement>(".home-chart-modes button")[1]
        .click();
    });
    expect(container.textContent).not.toContain("updates delayed");
    expect(container.textContent).toContain("No recent TPS samples");
  } finally {
    await cleanup();
  }
});

test("keeps guilds first, expires stalled feeds and isolates replacement and reconnect payloads", async () => {
  vi.useFakeTimers();
  const socket = io({ autoConnect: false });
  const otherListener = vi.fn();
  socket.connected = true;
  const { container, render, cleanup } = await mountHome(socket);
  socket.on("chainInfo", otherListener);
  try {
    await act(async () => {
      socket.listeners("chainInfo")[0]({
        head_block_num: 105,
        last_irreversible_block_num: 95,
        head_block_producer: "guild",
      });
      socket.listeners("statistics")[0]({
        market_data: { current_price: { usd: 0.15 } },
        atomicassets: { assets_count: 123 },
      });
      socket.listeners("txsPerSecond")[0]({
        timestamp: "2026-01-01T00:00:10",
        data: 12,
      });
      socket.listeners("topPerSecondDapps")[0]({
        timestamp: "2026-01-01T00:00:10",
        data: [{ name: "contract.one", count: 24 }],
      });
    });
    const metric = (label: string) =>
      Array.from(container.querySelectorAll("dt")).find(
        (dt) => dt.textContent === label,
      )?.nextElementSibling;
    expect(metric("Head block").querySelector("a").getAttribute("href")).toBe(
      "/block/105",
    );
    expect(
      metric("Last irreversible").querySelector("a").getAttribute("href"),
    ).toBe("/block/95");
    expect(metric("NFTs created").textContent).toBe("123");
    expect(container.querySelector('.home-heading [role="status"]')).toBeNull();
    expect(container.querySelector("a[aria-current]").textContent).toBe(
      "Guilds",
    );
    expect(container.querySelector("table").textContent).toContain("Producing");
    expect(container.textContent).not.toMatch(
      /NaN|undefined|TPS Record|carbon neutral/,
    );

    await act(async () => {
      vi.advanceTimersByTime(10_000);
      socket.listeners("chainInfo")[0]({ head_block_num: 105 });
      vi.advanceTimersByTime(5_000);
    });
    expect(container.textContent).toContain("Block updates delayed");
    expect(container.textContent).toContain("Contract updates delayed");
    const [contracts, tps] = container.querySelectorAll<HTMLButtonElement>(
      ".home-chart-modes button",
    );
    await act(async () => tps.click());
    expect(container.textContent).toContain("TPS updates delayed");
    await act(async () => contracts.click());
    expect(container.textContent).not.toContain("Producing");

    const replacement = io({ autoConnect: false });
    replacement.connected = true;
    await render(replacement);
    expect(socket.listeners("chainInfo")).toEqual([otherListener]);
    expect(socket.listeners("topPerSecondDapps")).toHaveLength(0);
    await act(async () => {
      replacement.listeners("chainInfo")[0]({ head_block_num: 99 });
      replacement.listeners("statistics")[0]({
        market_data: {},
        atomicassets: { transfers_24h: "0" },
      });
      replacement.listeners("txsPerSecond")[0]({
        timestamp: "2026-01-01T00:00:05",
        data: "7",
      });
      replacement.listeners("topPerSecondDapps")[0]({
        timestamp: "2026-01-01T00:00:05",
        data: [{ name: "older", count: 23 }],
      });
    });
    expect(metric("Transactions / sec").textContent).toBe("7");
    expect(metric("NFT transfers (24h)").textContent).toBe("0");
    expect(metric("NFTs created").textContent).toBe("—");
    expect(metric("Last irreversible").querySelector("a")).toBeNull();
    expect(container.textContent).toContain("older");
    expect(container.textContent).not.toContain("contract.one");

    await act(async () =>
      replacement.listeners("disconnect")[0]("transport close"),
    );
    expect(container.textContent).toContain("Disconnected");
    expect(container.textContent).not.toContain("older");
    await act(async () => {
      replacement.listeners("connect")[0]();
      replacement.listeners("txsPerSecond")[0]({ data: 3 });
      replacement.listeners("topPerSecondDapps")[0]({
        data: [{ name: "legacy", count: 9 }],
      });
    });
    expect(metric("Transactions / sec").textContent).toBe("3");
    expect(container.textContent).toContain("No timestamp");
    expect(container.textContent).toContain("legacy");
    expect(container.textContent).not.toMatch(/NaN|undefined/);
  } finally {
    await cleanup();
    socket.off();
  }
});

test("keeps focused and paused block destinations stable until the user resumes", async () => {
  const socket = io({ autoConnect: false });
  socket.connected = true;
  const { container, cleanup } = await mountHome(socket);
  const publish = (head_block_num: number) =>
    act(async () => {
      socket.listeners("chainInfo")[0]({ head_block_num });
    });
  try {
    await publish(100);
    const head = container.querySelector<HTMLAnchorElement>(".home-metrics a")!;
    const pause = container.querySelector<HTMLButtonElement>(".feed-pause")!;
    await act(async () => head.focus());
    await publish(101);
    expect(head.getAttribute("href")).toBe("/block/100");
    await act(async () => pause.focus());
    expect(head.getAttribute("href")).toBe("/block/101");
    await act(async () => pause.click());
    expect(pause.textContent).toBe("Resume updates");
    await publish(102);
    await publish(103);
    expect(head.textContent).toBe("101");
    expect(head.getAttribute("href")).toBe("/block/101");
    await act(async () => pause.click());
    expect(pause.textContent).toBe("Pause updates");
    expect(head.getAttribute("href")).toBe("/block/103");
  } finally {
    await cleanup();
    socket.off();
  }
});
