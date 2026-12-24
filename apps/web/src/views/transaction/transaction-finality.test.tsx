// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, test } from "vitest";
import config from "../../app/config";
import {
  WalletContext,
  type WalletContextType,
} from "../../app/contexts/wallet-context";
import { normalizeV2Transaction } from "../../app/services/historyAdapters";
import Transaction from "./transaction";

test("a historical transaction without action ordinals still shows the chain's pending status", () => {
  const client = new QueryClient();
  client.setQueryData(
    ["transaction", "example"],
    normalizeV2Transaction({
      executed: true,
      trx_id: "example",
      actions: [
        {
          block_num: 101,
          timestamp: "2020-01-01T00:00:00",
          act: { account: "eosio", name: "noop", authorization: [], data: {} },
        },
      ],
    }),
  );
  client.setQueryData(["blockFinality", config.network, config.chain_id], {
    lib: 100,
    head: 110,
  });
  const html = renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <HelmetProvider>
        <WalletContext.Provider value={{} as WalletContextType}>
          <MemoryRouter initialEntries={["/transaction/example?tab=traces"]}>
            <Routes>
              <Route path="/transaction/:id" element={<Transaction />} />
            </Routes>
          </MemoryRouter>
        </WalletContext.Provider>
      </HelmetProvider>
    </QueryClientProvider>,
  );
  client.clear();
  expect(html).toContain("Pending irreversibility");
  expect(html).toContain("noop");
});
