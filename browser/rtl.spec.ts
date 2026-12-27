import { expect } from "@playwright/test";

import { test } from "./providers";

test("RTL account tabs reveal the hidden edge and scroll back", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/v1/chain/get_abi", (route) =>
    route.fulfill({ json: { abi: { tables: [{ name: "assets" }] } } }),
  );
  await page.goto("/account/alice#transactions");
  const tabs = page.getByRole("navigation", { name: "Account sections" });
  await expect(tabs).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  await page.setViewportSize({ width: 320, height: 740 });
  const left = page.getByRole("button", {
    name: "Scroll Account sections left",
  });
  const right = page.getByRole("button", {
    name: "Scroll Account sections right",
  });
  await expect(left).toBeVisible();
  await expect(right).toBeHidden();
  await left.click();
  await expect(right).toBeVisible();
  await right.click();
  await expect(right).toBeHidden();
  await expect(tabs.getByRole("link", { name: "Transactions" })).toBeInViewport(
    { ratio: 0.99 },
  );
  const last = tabs.getByRole("link", { name: "Contract" });
  await last.click();
  await expect(last).toHaveAttribute("aria-current", "page");
  await page.setViewportSize({ width: 375, height: 740 });
  await expect(last).toBeInViewport({ ratio: 0.99 });
});

test("RTL account menu keeps wallet actions inside the viewport", async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/wallet/transfer");
  const login = page
    .getByRole("button", { name: "Login" })
    .and(page.locator("input"));
  await expect(login).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  await login.click();
  await page.getByRole("button", { name: "alice", exact: true }).click();
  await expect(page.getByRole("button", { name: "Log Out" })).toBeInViewport({
    ratio: 1,
  });
  await expect(
    page.getByRole("button", { name: "Add Account" }),
  ).toBeInViewport({ ratio: 1 });
});
