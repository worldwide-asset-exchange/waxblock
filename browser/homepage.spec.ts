import { expect, type Page, type Route } from "@playwright/test";

import { test } from "./providers";

// Neither request may depend on the other response. The browser build
// aliases the WharfKit modules to a single wallet fixture.
async function holdChunks(page: Page) {
  const held = new Map<string, Route>();
  const chunks =
    /\/assets\/(block|route-messages|manage-accounts|wallet)-[\w-]{8}\.js$/;
  await page.route(chunks, (route) => {
    held.set(route.request().url().match(chunks)![1], route);
  });
  return held;
}

test("the homepage waits for login to request the wallet and account menu together", async ({
  page,
}) => {
  const held = await holdChunks(page);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("table", { name: "Guild rankings" }),
  ).toContainText("Producing");
  await expect(page.getByRole("link", { name: "WAX / USD" })).toHaveAttribute(
    "title",
    "Token details",
  );
  expect(held.size).toBe(0);

  const login = page.getByRole("button", { name: "Login", exact: true });
  await login.press("Enter");
  await expect
    .poll(() => [...held.keys()].sort())
    .toEqual(["manage-accounts", "wallet"]);
  await expect(login).toBeFocused();
  await held.get("wallet")!.continue();
  const account = page.getByRole("button", { name: "alice", exact: true });
  await expect(account).toBeDisabled();
  await expect(login).toHaveCount(0);
  await held.get("manage-accounts")!.continue();
  await expect(account).toBeEnabled();
  await expect(account).toBeFocused();
});

test("direct navigation requests the page and its English fallback in parallel", async ({
  page,
}) => {
  const held = await holdChunks(page);
  await page.goto("/block/12345", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("status", { name: "Loading page" }),
  ).toBeVisible();
  await expect
    .poll(() => [...held.keys()].sort())
    .toEqual(["block", "route-messages"]);
  await Promise.all([...held.values()].map((route) => route.continue()));
  await expect(
    page.getByRole("heading", { name: "Block #12,345" }),
  ).toBeVisible();
  await expect(page.getByText("Irreversible", { exact: true })).toBeVisible();
});

test("keyboard shortcuts bypass the header without changing the selected tab", async ({
  page,
}) => {
  await page.goto("/#proxies");
  const main = page.getByRole("main");
  await expect(main).toBeVisible();
  await expect(main.getByRole("banner")).toHaveCount(0);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(main).toBeFocused();
  await expect(page).toHaveURL("/#proxies");
  await skip.focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to explorer pages" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  const directory = page.getByRole("navigation", { name: "Explorer pages" });
  await expect(directory).toBeFocused();
  await expect(page).toHaveURL("/#proxies");
  await page.keyboard.press("Tab");
  await expect(
    directory.getByRole("link", { name: "Transactions" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/transactions");
  await expect(main).toBeFocused();
});

test("the mobile menu scrolls to the last link with every group expanded", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile);
  await page.setViewportSize({ width: 360, height: 480 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open navigation" }).tap();
  const menu = page.getByRole("navigation", { name: "Main", exact: true });
  for (const group of ["Explore", "Analytics", "Tools", "Governance"]) {
    await menu.getByText(group, { exact: true }).tap();
  }
  const settings = menu.getByRole("link", { name: "Settings" });
  await settings.focus();
  await expect(settings).toBeInViewport({ ratio: 1 });
  await settings.press("Enter");
  await expect(page).toHaveURL(/\/settings/);
});
