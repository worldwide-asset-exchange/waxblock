import { expect, type Page } from "@playwright/test";
import axe from "axe-core";

import { test } from "./providers";

declare global {
  interface Window {
    axe: typeof axe;
  }
}

async function checkAccessibility(page: Page) {
  const violations = await page.evaluate(async () => {
    const results = await window.axe.run(document, {
      runOnly: {
        type: "rule",
        values: [
          ...window.axe
            .getRules(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
            .map((rule) => rule.ruleId),
          "empty-table-header",
          "scrollable-region-focusable",
        ],
      },
      resultTypes: ["violations"],
    });
    return results.violations.map(({ id, helpUrl, nodes }) => ({
      id,
      helpUrl,
      failures: nodes.map(({ target, failureSummary }) => ({
        target,
        failureSummary,
      })),
    }));
  });
  expect(violations).toEqual([]);
}

test("homepage and expanded navigation pass automated accessibility checks", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("table", { name: "Guild rankings" }),
  ).toContainText("Producing");
  await page.addScriptTag({ content: axe.source });
  await checkAccessibility(page);

  const trigger = page.getByRole("button", {
    name: isMobile ? "Open navigation" : "More",
    exact: true,
  });
  await trigger.press("Enter");
  if (isMobile) {
    await page
      .getByRole("dialog", { name: "Menu" })
      .getByText("Explore", { exact: true })
      .press("Enter");
  }
  const transactions = page
    .getByRole("banner")
    .getByRole("link", { name: /^Transactions/ });
  await expect(transactions).toBeVisible();
  await transactions.hover();
  await checkAccessibility(page);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("account history and token links are distinguishable", async ({
  page,
}) => {
  await page.route("**/api/v1/tokens", (route) =>
    route.fulfill({
      json: [
        {
          key: "WAX-wax-eosio.token",
          symbol: "WAX",
          account: "eosio.token",
          metadata: { name: "WAX" },
          marketdata: { price_usd: 0.05 },
        },
      ],
    }),
  );
  await page.goto("/account/alice");
  await expect(page.getByText(/sent 1\.00000001 WAX/i)).toBeVisible();
  await page.addScriptTag({ content: axe.source });
  await checkAccessibility(page);
  await page
    .getByRole("navigation", { name: "Account sections" })
    .getByRole("link", { name: "Tokens" })
    .click();
  await expect(
    page.getByRole("main").getByRole("link", { name: "WAX", exact: true }),
  ).toBeVisible();
  await checkAccessibility(page);
});

test("wallet tools identify the resource and keep multisig messages readable", async ({
  page,
  isMobile,
}) => {
  await page.goto("/wallet/resources/stake");
  await page.getByRole("main").getByRole("button", { name: "Login" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: /Manage CPU\/NET Stake/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Account details" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  if (!isMobile)
    await expect(
      page.getByRole("navigation", { name: "Wallet navigation" }),
    ).toBeVisible();
  for (const resource of ["CPU", "NET"]) {
    for (const percentage of [25, 50, 75, 100]) {
      await expect(
        page.getByRole("button", {
          name: `${percentage}% ${resource} stake (WAX)`,
          exact: true,
        }),
      ).toBeVisible();
    }
  }
  await page.addScriptTag({ content: axe.source });
  await checkAccessibility(page);
  if (isMobile)
    await page.getByRole("button", { name: /Wallet tools/ }).click();
  await page
    .getByRole("navigation", { name: "Wallet navigation" })
    .getByRole("link", { name: "MSIG", exact: true })
    .click();
  await expect(page.getByText("No Actions Found")).toBeVisible();
  await checkAccessibility(page);
  await page.getByRole("button", { name: /Add new action/i }).click();
  await checkAccessibility(page);
});

test("overflowing transactions are keyboard scrollable only while needed", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/transactions");
  const region = page.getByRole("region", { name: "Live transactions" });
  await expect(region).toHaveAttribute("tabindex", "0");
  await page.getByRole("main").getByRole("textbox").last().focus();
  await page.keyboard.press("Tab");
  await expect(region).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => region.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(region).toHaveCount(0);
  await expect(page.getByRole("table")).toBeVisible();
});

test("wallet and token tables expose column labels at every width", async ({
  page,
}) => {
  await page.route("**/api/v1/tokens/stats", (route) =>
    route.fulfill({
      json: {
        token_price_usd: 1,
        market_cap_usd: 1,
        tokens_market_cap_usd: 1,
        token_tokens_market_cap_usd: 2,
      },
    }),
  );
  await page.goto("/tokens");
  await expect(
    page.getByRole("columnheader", { name: "Market cap" }),
  ).toHaveCount(1);
  await page.addScriptTag({ content: axe.source });
  await checkAccessibility(page);
  await page.goto("/wallet");
  await page.getByRole("main").getByRole("button", { name: "Login" }).click();
  await expect(page.getByRole("columnheader", { name: "Actions" })).toHaveCount(
    1,
  );
  await page.addScriptTag({ content: axe.source });
  await checkAccessibility(page);
});
