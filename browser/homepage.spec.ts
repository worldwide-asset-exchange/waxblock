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
