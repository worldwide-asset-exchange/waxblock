// @vitest-environment happy-dom
import { act, type ContextType } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, test, vi } from "vitest";
import { WalletContext } from "../../app/contexts/wallet-context";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import Msig from "./msig";

vi.mock("react-helmet-async", () => ({ Helmet: () => null }));
vi.mock("../../app/services/blockchainApiManager", () => ({
  default: { getTableRows: vi.fn() },
}));

test("offers a retry when the approvals and proposal RPC calls both fail", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const getTableRows = vi.mocked(BlockchainApiManager.getTableRows);
  getTableRows.mockRejectedValue(new Error("RPC unavailable"));
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wallet = {
    session: null,
    networkEndpoints: { rpcEndpoint: "https://chain.example" },
  } as ContextType<typeof WalletContext>;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);

  try {
    await act(async () =>
      root.render(
        <WalletContext.Provider value={wallet}>
          <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={["/msig/alice/sample"]}>
              <Routes>
                <Route path="/msig/:scope/:name" element={<Msig />} />
              </Routes>
            </MemoryRouter>
          </QueryClientProvider>
        </WalletContext.Provider>,
      ),
    );
    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });

    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Unable to load this proposal.");
    getTableRows.mockResolvedValue({ rows: [] });
    await act(async () => alert?.querySelector("button")?.click());
    expect(getTableRows).toHaveBeenCalledTimes(4);
    expect(
      getTableRows.mock.calls.map(([params]) => params.table).sort(),
    ).toEqual(["approvals2", "approvals2", "proposal", "proposal"]);
  } finally {
    await act(async () => root.unmount());
    container.remove();
    queryClient.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
