import { readFile } from "node:fs/promises";

import { expect } from "@playwright/test";

import type { HyperionActionsResponse } from "../apps/web/src/app/types/blockchain";
import { test, transaction, transactionId } from "./providers";

test("preview and download only the matching transfers from account history", async ({
  page,
  isMobile,
}) => {
  const [transfer] = transaction.actions;
  const history: HyperionActionsResponse = {
    actions: [
      { ...transfer, status: "executed" },
      {
        ...transfer,
        trx_id: "c".repeat(64),
        global_sequence: 123455,
        receipts: [{ receiver: "eosio.token", global_sequence: 123455 }],
        act: {
          ...transfer.act,
          data: {
            ...transfer.act.data,
            quantity: "5.00000000 WAX",
            memo: "Dinner",
          },
        },
      },
    ],
    total: { value: 2 },
  };
  await page.route("**/v2/history/get_actions?*", (route) =>
    route.fulfill({ json: history }),
  );
  await page.route("**/v2/health", (route) =>
    route.fulfill({
      json: {
        health: [{ status: "OK", service_data: { first_indexed_block: 1 } }],
      },
    }),
  );
  await page.goto("/account/alice#transactions");
  const dinner = page.getByText(/sent 5\.00000000 WAX/i);
  await expect(dinner).toBeVisible();
  if (isMobile) await page.getByRole("button", { name: /^Filters \(/ }).tap();
  await page.getByRole("button", { name: "Send Token" }).click();
  await page.getByRole("searchbox", { name: "Search this page" }).fill("Lunch");
  if (isMobile) await page.getByRole("button", { name: "Done" }).tap();
  await expect(page.getByText(/sent 1\.00000001 WAX/i)).toBeVisible();
  await expect(dinner).toBeHidden();

  await page.getByRole("button", { name: "Export", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Export transactions for alice",
  });
  await expect(
    dialog.getByRole("radio", { name: "Filtered history" }),
  ).toBeChecked();
  await dialog.getByRole("radio", { name: "JSON" }).check();
  await dialog.getByRole("button", { name: "This month" }).click();
  const previewButton = dialog.getByRole("button", { name: "Preview export" });
  const [request] = await Promise.all([
    page.waitForRequest("**/v2/history/get_actions?*"),
    previewButton.click(),
  ]);
  expect(Object.fromEntries(new URL(request.url()).searchParams)).toMatchObject(
    {
      account: "alice",
      "transfer.from": "alice",
      after: "2026-01-01T00:00:00.000Z",
    },
  );
  const preview = dialog.getByRole("region", { name: /Preview/ });
  await expect(preview.getByRole("listitem")).toHaveCount(1);
  await expect(preview).toContainText("1.00000001 WAX");
  await expect(preview).toContainText("Lunch");

  async function download(format: "JSON" | "CSV") {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      dialog.getByRole("button", { name: "Download " + format }).click(),
    ]);
    expect(file.suggestedFilename()).toBe(
      "alice_transactions." + format.toLowerCase(),
    );
    return readFile(await file.path(), "utf8");
  }

  expect(JSON.parse(await download("JSON"))).toMatchObject({
    account: "alice",
    complete: true,
    actions: [
      {
        trx_id: transactionId,
        status: "executed",
        act: { data: { quantity: "1.00000001 WAX", memo: "Lunch" } },
      },
    ],
  });
  await dialog.getByRole("button", { name: "Edit options" }).click();
  await dialog.getByRole("radio", { name: "CSV", exact: true }).check();
  await previewButton.click();
  const csv = await download("CSV");
  expect(csv).toContain(transactionId);
  expect(csv).toContain('"1.00000001","WAX","Lunch"');
  expect(csv).not.toContain("Dinner");
});

test("portfolio changes sync across tabs and preserve labels and privacy on reload", async ({
  page,
  context,
}) => {
  await page.goto("/account/alice");
  const add = page.getByRole("button", { name: "Add to portfolio" });
  await expect(add).toBeVisible();
  const portfolio = await context.newPage();
  await portfolio.goto("/portfolio");
  await expect(portfolio.getByLabel("Public account names")).toBeVisible();
  await add.click();
  await expect(
    page.getByRole("link", { name: "View portfolio" }),
  ).toBeVisible();
  const alice = portfolio.getByRole("region", { name: "alice" });
  const balance = "42.12345678 WAX";
  await expect(alice).toContainText(balance);
  await alice.getByRole("button", { name: "Details for alice" }).click();
  await alice.getByLabel("Local label").fill("Savings");
  await alice.getByRole("button", { name: "Save label" }).click();
  await portfolio.getByRole("button", { name: "Hide balances" }).click();
  await portfolio.reload();
  await expect(portfolio.getByText("1 of 1 accounts loaded")).toBeVisible();
  await expect(alice.getByRole("link")).toContainText("Savings");
  await expect(alice).not.toContainText(balance);
  const totals = portfolio.getByRole("region", { name: "Combined balances" });
  await expect(totals).not.toContainText(balance);
  await portfolio.getByRole("button", { name: "Show balances" }).click();
  await expect(totals).toContainText(balance);
  await alice.getByRole("button", { name: "Details for alice" }).click();
  await alice
    .getByRole("button", { name: "Remove account alice from this list" })
    .click();
  await expect(add).toBeVisible();
});
