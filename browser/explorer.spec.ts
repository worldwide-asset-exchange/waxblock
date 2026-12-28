import { expect } from "@playwright/test";

import { test, transactionId } from "./providers";

test("contract hashes use the available column width and wrap on phones", async ({
  page,
  isMobile,
}) => {
  const hash =
    "39f671ac0f8040b9496641bb93dc3770bd0c8318b4481f2654fa1e8b385981af";
  await page.route("**/v1/chain/get_abi", (route) =>
    route.fulfill({ json: { abi: { tables: [{ name: "abihash" }] } } }),
  );
  await page.route("**/v1/chain/get_table_rows", (route) =>
    route.request().postDataJSON()?.table === "abihash"
      ? route.fulfill({
          json: { rows: [{ owner: "alice", hash }], more: false },
        })
      : route.fallback(),
  );
  await page.goto("/account/alice#contract-tables");
  const value = page.getByRole("button", { name: hash });
  await expect(value).toBeVisible();
  await page.getByRole("button", { name: "Wrap values" }).click();
  const lines = await value.evaluate((button) => {
    const range = document.createRange();
    range.selectNodeContents(button);
    return range.getClientRects().length;
  });
  if (isMobile) expect(lines).toBeGreaterThan(1);
  else expect(lines).toBe(1);
  const results = page.getByRole("region", { name: "abihash results" });
  expect(await results.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});

test("contract tables retain rows and column choices with desktop expansion", async ({
  page,
  isMobile,
}) => {
  await page.route("**/v1/chain/get_abi", (route) =>
    route.fulfill({
      json: { abi: { tables: [{ name: "assets" }, { name: "offers" }] } },
    }),
  );
  let requests = 0;
  await page.route("**/v1/chain/get_table_rows", (route) => {
    const { table, lower_bound } = route.request().postDataJSON();
    if (table !== "assets" && table !== "offers") return route.fallback();
    requests++;
    const rows = Array.from({ length: 25 }, (_, i) => ({
      id: Number(lower_bound || 0) + i,
      owner: "alice",
      memo: "sample",
    }));
    return route.fulfill({
      json: { rows, more: !lower_bound, next_key: "25" },
    });
  });
  await page.goto("/account/alice?limit=25#contract-tables");
  const button = (name: string) => page.getByRole("button", { name });
  const results = page.getByRole("region", { name: "assets results" });
  await button("Load more rows").click();
  await expect(results.getByRole("row")).toHaveCount(51);
  await button("Columns").click();
  await page.getByRole("checkbox", { name: "memo" }).uncheck();
  await button("Columns").click();
  if (isMobile) {
    await expect(button("Expand table")).toBeHidden();
    await expect(
      results.getByRole("columnheader", { name: "memo" }),
    ).toBeHidden();
    await expect(results.getByRole("row")).toHaveCount(51);
    return;
  }
  await results.evaluate((el) => (el.scrollTop = 300));
  await button("Expand table").click();
  await expect(button("Collapse table")).toBeFocused();
  await expect(
    page.getByRole("navigation", { name: "Account sections" }),
  ).toBeHidden();
  await expect(
    results.getByRole("columnheader", { name: "memo" }),
  ).toBeHidden();
  await expect(results.getByRole("row")).toHaveCount(51);
  expect(await results.evaluate((el) => el.scrollTop)).toBe(300);
  await results.evaluate((el) => (el.scrollTop = 600));
  await button("Choose table").click();
  await page.keyboard.press("Escape");
  await expect(button("Collapse table")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(button("Expand table")).toBeFocused();
  expect(await results.evaluate((el) => el.scrollTop)).toBe(600);
  expect(requests).toBe(2);
  await button("Expand table").click();
  await button("Choose table").click();
  await page.getByRole("link", { name: "offers" }).click();
  await expect(
    page.getByRole("region", { name: "offers results" }),
  ).toBeVisible();
  await button("Collapse table").click();
  await expect(button("Expand table")).toBeFocused();
});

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
  await expect(
    page.getByRole("heading", { name: "alice", level: 1 }),
  ).toBeVisible();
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
