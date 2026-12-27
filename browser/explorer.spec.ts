import { expect } from "@playwright/test";

import { test, transactionId } from "./providers";

test("follow the latest irreversible block to a transfer and copy its full ID", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await expect(
    page.getByRole("table", { name: "Guild rankings" }),
  ).toContainText("Producing");
  await page.getByRole("link", { name: "12,345" }).click();
  await expect(page).toHaveURL("/block/12345");
  await expect(
    page.getByRole("heading", { name: "Block #12,345" }),
  ).toBeVisible();
  await expect(page.getByText("Irreversible", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: transactionId.slice(0, 8) }).click();
  await expect(page).toHaveURL("/transaction/" + transactionId);
  await expect(page.getByText("Executed", { exact: true })).toBeVisible();
  await expect(page.getByText("Irreversible", { exact: true })).toBeVisible();
  const actions = page.getByRole("list", { name: "Transaction actions" });
  await expect(actions).toContainText("1.00000001 WAX");
  await expect(actions).toContainText("From alice to bob");
  await page.getByRole("button", { name: "Copy transaction ID" }).click();
  await expect(page.getByText("Copied", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    transactionId,
  );
});

test("search for an account, inspect activity and reload its tokens tab", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  const search = page.getByLabel(
    "Search accounts, blocks, transactions and public keys",
  );
  if (isMobile) {
    await page.getByRole("button", { name: "Open search" }).tap();
    await expect(search).toBeFocused();
  }
  await search.fill("ali");
  const result = page.getByRole("option", { name: /alice/ });
  await expect(result).toBeVisible();
  if (isMobile) await result.tap();
  else {
    await search.press("ArrowDown");
    await search.press("Enter");
  }
  await expect(page).toHaveURL("/account/alice");
  await expect(page.getByRole("heading", { name: "alice" })).toBeVisible();
  await expect(page.getByText(/sent 1\.00000001 WAX/i)).toBeVisible();
  if (isMobile)
    await page.getByRole("button", { name: "Staking and resources" }).tap();
  await expect(
    page.getByRole("group", { name: "Resource usage" }),
  ).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Account sections" });
  const tokens = tabs.getByRole("link", { name: "Tokens" });
  await tokens.click();
  await expect(page).toHaveURL("/account/alice#tokens");
  await page.reload();
  await expect(tokens).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByText("42.12345678 WAX", { exact: true }),
  ).toBeVisible();
});
