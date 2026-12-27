// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { Socket } from "socket.io-client";
import { afterEach, expect, test, vi } from "vitest";

import {
  WalletContext,
  type WalletContextType,
} from "../../app/contexts/wallet-context";
import Analytics from "./analytics";
import { loadHistory } from "./history";

vi.mock("react-helmet-async", () => ({ Helmet: () => null }));

const endpoint = "https://history.example";
const wallet = {
  networkEndpoints: { historyV2Endpoint: endpoint },
} as WalletContextType;
const now = Date.parse("2026-05-03T02:15:00Z");

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("shows only completed UTC intervals from the selected provider and isolates gaps from live TPS", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const fetch = vi.fn(async (url: string) => {
    const params = new URL(url).searchParams;
    const period = params.get("period");
    const to = params.get("end_date")!;
    const from = new Date(
      Date.parse(to) - (period === "1d" ? 86400000 : 3600000),
    ).toISOString();
    const usage = { period, from, to, tx_count: 10, action_count: 20 };
    switch (fetch.mock.calls.length) {
      case 1:
        return Response.json({ ...usage, period: "24h", tx_count: 0 });
      case 2:
        return Response.json({ ...usage, action_count: -1 });
      case 3:
        return Response.json({ ...usage, from: to });
      case 4:
        return Response.json({ ...usage, last_indexed_block_time: from });
      case 5:
        return Response.json({}, { status: 503 });
      default:
        return Response.json(usage);
    }
  });
  vi.stubGlobal("fetch", fetch);
  vi.spyOn(Socket.prototype, "connect").mockImplementation(function (
    this: Socket,
  ) {
    this.listeners("connect").forEach((fn) => fn());
    for (const listener of this.listeners("txsPerSecond")) {
      listener({ timestamp: "2026-05-03T02:14:56", data: 8 });
      listener({ timestamp: "2026-05-03T02:14:58", data: 2 });
      listener({ timestamp: "2026-05-03T02:14:59", data: 0 });
    }
    return this;
  });
  const client = new QueryClient();
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const values = (selector: string) =>
    Array.from(container.querySelectorAll(selector), (el) => el.textContent);
  try {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={client}>
            <WalletContext value={wallet}>
              <Analytics />
            </WalletContext>
          </QueryClientProvider>
        </MemoryRouter>,
      ),
    );
    await act(async () => vi.advanceTimersByTimeAsync(10));
    expect(fetch).toHaveBeenCalledTimes(7);
    expect(fetch.mock.calls[0][0]).toBe(
      endpoint +
        "/v2/stats/get_action_usage?period=1d&end_date=2026-05-03T00%3A00%3A00.000Z",
    );
    expect(container.textContent).toContain(
      "Daily · Apr 26, 2026 – May 2, 2026 UTC",
    );
    expect(values(".analytics-coverage")).toEqual([
      "4 of 7 intervals",
      "3 of 7 intervals",
    ]);
    expect(values(".analytics-totals dd:first-of-type")).toEqual(["30", "60"]);
    const inspect = (key: string) => {
      container
        .querySelector(".analytics-chart svg")!
        .dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      return container.querySelector(".ts-chart-tooltip")!.textContent;
    };
    expect(inspect("End")).toContain("May 2, 2026 UTC");
    expect(values(".ts-chart-tooltip__row")).toEqual([
      "Est. transactions0",
      "Actions20",
    ]);
    expect(inspect("ArrowLeft")).toContain("May 1, 2026 UTC");
    expect(values(".ts-chart-tooltip__row")).toEqual([
      "Est. transactions10",
      "ActionsUnavailable",
    ]);
    expect(inspect("ArrowLeft")).toContain("Apr 27, 2026 UTC");
    const details = container.querySelector("details")!;
    expect(details.open).toBe(false);
    details.querySelector("summary")!.click();
    expect(details.open).toBe(true);
    expect(values("tbody td").slice(0, 10)).toEqual([
      "0",
      "20",
      "10",
      "—",
      "—",
      "—",
      "—",
      "—",
      "—",
      "—",
    ]);
    expect(values("tfoot td")).toEqual(["30", "60"]);

    expect(values("dd").slice(0, 3)).toEqual(["0", "4", "8"]);
    expect(container.textContent).toContain("3 of 30 seconds sampled");
    await act(async () =>
      container.querySelector<HTMLButtonElement>("[aria-pressed]")!.click(),
    );
    await act(async () => vi.advanceTimersByTimeAsync(10));
    expect(fetch).toHaveBeenCalledTimes(13);
    expect(container.textContent).toContain(
      "Hourly · May 2, 2026 20:00 – May 3, 2026 02:00 UTC",
    );
    expect(inspect("Home")).toContain("May 2, 2026 20:00 UTC");
    expect(values("tbody th")).toEqual([
      "May 3, 01:00",
      "May 3, 00:00",
      "May 2, 23:00",
      "May 2, 22:00",
      "May 2, 21:00",
      "May 2, 20:00",
    ]);
    expect(values("tfoot td")).toEqual(["60", "120"]);
    await act(async () => vi.advanceTimersByTimeAsync(15000));
    expect(values("dd").slice(0, 3)).toEqual(["—", "—", "—"]);
    expect(fetch).toHaveBeenCalledTimes(13);

    // A partial refresh can correct one count even if the rest are rate limited.
    const refresh = container.querySelector<HTMLButtonElement>(
      '[role="group"] button:not([aria-pressed])',
    )!;
    fetch
      .mockResolvedValueOnce(
        Response.json({
          period: "1h",
          from: "2026-05-03T01:00:00Z",
          to: "2026-05-03T02:00:00Z",
          tx_count: 0,
        }),
      )
      .mockImplementation(async () =>
        Response.json({ status: "error" }, { status: 429 }),
      );
    for (const requests of [15, 17]) {
      await act(async () => refresh.click());
      await act(async () => vi.advanceTimersByTimeAsync(10));
      expect(fetch).toHaveBeenCalledTimes(requests);
      expect(values("tfoot td")).toEqual(["50", "120"]);
      expect(container.querySelector('[role="status"]')!.textContent).toContain(
        "previously verified",
      );
    }
  } finally {
    await act(async () => root.unmount());
    container.remove();
    client.clear();
  }
});

test("limits requests to two at a time and stops on rate limiting", async () => {
  const fetch = vi.fn(async () => Response.json({}, { status: 429 }));
  vi.stubGlobal("fetch", fetch);
  const rows = await loadHistory(
    endpoint,
    "14d",
    now,
    new AbortController().signal,
  );
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(rows).toHaveLength(14);
  expect(
    rows.every((row) => row.actions === null && row.transactions === null),
  ).toBe(true);
});

test("cancelling an in-flight range stops further batches", async () => {
  const controller = new AbortController();
  const fetch = vi.fn(async () => {
    await Promise.resolve();
    controller.abort();
    return Response.json({});
  });
  vi.stubGlobal("fetch", fetch);
  await expect(
    loadHistory(endpoint, "7d", now, controller.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(fetch).toHaveBeenCalledTimes(2);
});
