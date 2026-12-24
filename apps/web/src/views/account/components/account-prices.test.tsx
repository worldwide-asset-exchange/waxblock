// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { expect, test, vi } from "vitest";
import {
  WalletContext,
  type WalletContextType,
} from "../../../app/contexts/wallet-context";
import { formatUsdBalance } from "../../../app/utilities/account-prices";
import AccountSummary from "../../wallet/components/account-summary";
import Tokens from "./tokens";

vi.mock("../../../app/hooks/useTokenLogos", () => ({
  default: () => () => [],
}));

test("requires a real quote before showing a zero dollar balance", () => {
  for (const price of [undefined, null, 0, NaN, Infinity, -1]) {
    expect(formatUsdBalance(100, price)).toBe("USD unavailable");
  }
  expect(formatUsdBalance(0, 0.05)).toBe("$0.00");
  expect(formatUsdBalance(100, 0.05)).toBe("$5.00");
});

test("wallet summary and token rows keep balances visible with missing, zero and fallback prices", () => {
  const client = new QueryClient();
  client.setQueryData(
    ["tokens"],
    [
      { account: "example", symbol: "EMPTY", marketdata: { price_usd: 0 } },
      {
        account: "eosio.token",
        symbol: "WAX",
        marketdata: { price_usd: 0.05 },
      },
    ],
  );
  const wallet = {
    tokenPrice: null,
    walletAccount: { account: { core_liquid_balance: "20.00000000 WAX" } },
  } as WalletContextType;
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <WalletContext.Provider value={wallet}>
          <AccountSummary />
          <Tokens
            balances={[
              { contract: "example", currency: "EMPTY", amount: 1 },
              { contract: "example", currency: "UNKNOWN", amount: 1 },
              { contract: "eosio.token", currency: "WAX", amount: 20 },
            ]}
          />
        </WalletContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  client.clear();
  expect(container.textContent).not.toContain("$0.00");
  expect(container.querySelector(".metric_primary")?.textContent).toContain(
    "20.000 WAX",
  );
  expect(container.querySelector(".metric_primary small")?.textContent).toBe(
    "USD unavailable",
  );
  const rows = [...container.querySelectorAll("tbody tr")];
  expect(
    rows.map(
      (row) => row.querySelector(".account-token-subvalue")?.textContent,
    ),
  ).toEqual(["$1.00", "USD unavailable", "USD unavailable"]);
});
