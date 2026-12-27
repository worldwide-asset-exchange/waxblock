// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";

import {
  WalletContext,
  type WalletContextType,
} from "../../app/contexts/wallet-context";
import type { RammarketTableResponse } from "../../app/types/blockchain";
import ResourceCalculator from "./calculator";
import type { ResourceAccount } from "./estimates";

vi.mock("react-helmet-async", () => ({ Helmet: () => null }));

test("switches from size to budget locally and drops only the failed quote on refresh", async () => {
  const market: RammarketTableResponse = {
    rows: [
      { base: { balance: "2048 RAM" }, quote: { balance: "99.50000000 WAX" } },
    ],
  };
  const limits: ResourceAccount = {
    cpu_weight: "1000000000",
    cpu_limit: { max: 1250 },
    net_weight: -1,
    net_limit: { max: -1 },
  };
  const read = vi.fn(async (_url: string, request: RequestInit) => {
    const body = JSON.parse(String(request.body));
    if (body.table === "rammarket") return Response.json(market);
    return Response.json(limits);
  });
  vi.stubGlobal("fetch", read);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const container = document.createElement("div");
  const root = createRoot(container);
  const wallet = {
    networkEndpoints: { rpcEndpoint: "https://wax.greymass.com" },
  } as WalletContextType;
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <WalletContext value={wallet}>
            <ResourceCalculator />
          </WalletContext>
        </QueryClientProvider>,
      ),
    );
    await act(async () => vi.advanceTimersByTimeAsync(1));
    const ram = container.querySelector("#ram-result");
    const stake = container.querySelector("#stake-result");
    expect(container.textContent).toContain("49.75 WAX/KiB");
    expect(ram.textContent).toContain("100.00000000 WAX");
    expect(ram.textContent).toContain("33.00083332 WAX");
    expect(stake.textContent).toContain("1.25 ms");
    expect(stake.textContent).toContain("Unavailable");
    const buttons = [...container.querySelectorAll("button")];
    await act(async () =>
      buttons.find((button) => button.textContent === "WAX").click(),
    );
    expect(ram.textContent).toContain("20 bytes");
    expect(ram.textContent).toContain("0.00500000 WAX");
    expect(
      read.mock.calls.map(([url]) => new URL(url).pathname).sort(),
    ).toEqual(["/v1/chain/get_account", "/v1/chain/get_table_rows"]);

    read.mockImplementation(async (_, request) =>
      JSON.parse(String(request.body)).table
        ? Response.json({}, { status: 400 })
        : Response.json(limits),
    );
    await act(async () =>
      buttons.find((button) => button.textContent.includes("Refresh")).click(),
    );
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(container.textContent).toContain("RAM price unavailable");
    expect(ram.textContent).toBe("");
    expect(stake.textContent).toContain("1.25 ms");
  } finally {
    await act(async () => root.unmount());
    client.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
