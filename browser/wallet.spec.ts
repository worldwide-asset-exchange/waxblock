import { expect } from "@playwright/test";

import { test } from "./providers";
import type { TransferRequest } from "./wallet";

test("log in, validate a transfer, recover from a wallet rejection and log out", async ({
  page,
  isMobile,
}) => {
  const requests: TransferRequest[] = [];
  const review = Promise.withResolvers<void>();
  await page.exposeFunction("reviewTransfer", (request: TransferRequest) => {
    requests.push(request);
    return review.promise;
  });

  await page.goto("/");
  if (isMobile)
    await page.getByRole("button", { name: "Open navigation" }).tap();
  const menu = isMobile
    ? page.getByRole("dialog", { name: "Menu" })
    : page.getByRole("navigation", { name: "Main" });
  await menu.getByRole("link", { name: "Wallet" }).click();
  await expect(
    page.getByText("Please log in to view your wallet."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Login" })
    .and(page.locator("input"))
    .click();
  await expect(page.getByRole("heading", { name: "My Wallet" })).toBeVisible();
  const created = page.getByText(/Created: Jan 01 2024, 00:00:00/);
  await expect(created).toBeVisible();
  await expect(
    page.getByText("42.12345678 WAX", { exact: true }),
  ).toBeVisible();

  const navigation = isMobile
    ? page.getByRole("button", { name: /Wallet tools/ })
    : page.getByRole("navigation", { name: "Wallet navigation" });
  const navTop = await navigation.evaluate(
    (element) => element.getBoundingClientRect().top,
  );
  if (isMobile) await navigation.tap();
  await page.getByRole("link", { name: "Transfer Tokens" }).click();
  if (isMobile)
    await expect(
      page.getByRole("dialog", { name: "Wallet tools" }),
    ).toBeHidden();
  await expect(page).toHaveURL("/wallet/transfer");
  await expect(
    page.getByRole("heading", { name: "Transfer Tokens", level: 1 }),
  ).toBeVisible();
  await expect(navigation).toBeVisible();
  await expect(created).toBeVisible();
  expect(
    await navigation.evaluate((element) => element.getBoundingClientRect().top),
  ).toBe(navTop);
  await page.reload();
  await expect(page.getByLabel("From", { exact: true })).toHaveValue("alice");
  await expect(page.getByText("Balance: 42.12345678 WAX")).toBeVisible();
  await page.getByLabel("To", { exact: true }).fill("bob");
  const quantity = page.getByLabel("Quantity");
  await page.getByLabel("Memo (optional)").fill("Lunch");
  await quantity.fill("1.123456789");
  const invalidSubmit = page.getByRole("button", {
    name: "Transfer 1.123456789 WAX",
  });
  if (isMobile) await invalidSubmit.tap();
  else await invalidSubmit.click();
  await expect(quantity).toBeFocused();
  await expect(quantity).toHaveAccessibleDescription(
    "Use no more than 8 decimal places.",
  );
  expect(requests).toEqual([]);

  await quantity.fill("1.25");

  const submit = page.getByRole("button", { name: "Transfer 1.25 WAX" });
  await submit.press("Enter");
  await expect(
    page.getByRole("status").getByText("Sign transaction", { exact: true }),
  ).toBeVisible();
  await expect(quantity).toBeDisabled();
  review.resolve();
  await expect(page.getByRole("alert")).toContainText(
    "Transfer declined by test wallet.",
  );
  expect(requests).toEqual([
    {
      actions: [
        {
          account: "eosio.token",
          name: "transfer",
          authorization: [{ actor: "alice", permission: "active" }],
          data: {
            from: "alice",
            to: "bob",
            quantity: "1.25000000 WAX",
            memo: "Lunch",
          },
        },
      ],
    },
  ]);
  await expect(submit).toBeEnabled();
  await expect(quantity).toHaveValue("1.25");
  await page
    .getByRole("button", { name: "Dismiss wallet message" })
    .press("Enter");
  await expect(submit).toBeFocused();
  await page.getByRole("button", { name: "alice", exact: true }).click();
  await page.getByRole("button", { name: "Log Out" }).click();
  await expect(
    page.getByText("Please log in to view your wallet."),
  ).toBeVisible();
  await expect(quantity).toBeHidden();
  await page.reload();
  await expect(
    page.getByText("Please log in to view your wallet."),
  ).toBeVisible();
});
