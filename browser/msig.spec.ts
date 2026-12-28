import { expect } from "@playwright/test";
import { Serializer, Transaction } from "@wharfkit/antelope";

import { test, transactionId } from "./providers";

test("filters historical multisigs and retains the closing transaction on reload", async ({
  page,
  isMobile,
}) => {
  const proposer = "examplea.wam";
  const proposal_name = "wwwwwwwwwwww";
  await page.route("**/v2/history/get_actions?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    if (!query.get("filter")?.includes("eosio.msig:cancel"))
      return route.fallback();
    return route.fulfill({
      json: {
        actions: [
          {
            trx_id: transactionId,
            block_num: 12345,
            global_sequence: 123456,
            timestamp: "2026-01-15T12:00:00.000",
            act: {
              account: "eosio.msig",
              name: "cancel",
              data: { proposer, proposal_name, canceler: "otheracc.wam" },
            },
          },
        ],
      },
    });
  });
  if (isMobile) await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/msig");
  const nav = page.getByRole("navigation", { name: "Status" });
  await nav.getByRole("link", { name: "Cancelled" }).click();
  const form = page.getByRole("search", { name: "Multisig proposals" });
  await form.getByLabel("Proposer").fill(proposer);
  await form.getByLabel("Proposal name").fill(proposal_name);
  await form.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(
    "/msig/" + proposer + "?status=cancelled&name=" + proposal_name,
  );
  await page.reload();
  const results = page.locator(".msig-scroll");
  await expect(results.getByText(proposal_name, { exact: true })).toBeVisible();
  await expect(
    results.locator('a[href="/transaction/' + transactionId + '"]'),
  ).toBeVisible();
  await expect(results.getByText("otheracc.wam")).toBeVisible();
  expect(await results.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await results.getByRole("link", { name: proposal_name }).click();
  await expect(page).toHaveURL(
    "/msig/" + proposer + "/" + proposal_name + "?event=12345-123456",
  );
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(page.getByText(/No matching proposal request/)).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("old multisig tab links open the explorer and retain the search", async ({
  page,
}) => {
  await page.goto("/?name=sample#multisigs");
  await expect(page).toHaveURL("/msig?name=sample");
  await expect(page.getByLabel("Proposal name")).toHaveValue("sample");
});

test("opens a proposal from navigation and keeps its direct link usable after reload", async ({
  page,
  isMobile,
}) => {
  const scope = "examplea.wam";
  const proposal_name = "wwwwwwwwwwww";
  const packed_transaction = Serializer.encode({
    object: Transaction.from({
      expiration: "2026-02-01T00:00:00",
      ref_block_num: 1,
      ref_block_prefix: 0,
      actions: [],
    }),
  }).hexString;
  await page.route("**/v1/chain/get_table_by_scope", (route) =>
    route.fulfill({ json: { rows: [{ scope, count: 1 }], more: "" } }),
  );
  await page.route("**/v1/chain/get_table_rows", (route) => {
    const { code, table } = route.request().postDataJSON();
    if (code !== "eosio.msig") return route.fallback();
    const row =
      table === "proposal"
        ? { proposal_name, packed_transaction }
        : {
            proposal_name,
            requested_approvals: [
              { level: { actor: scope, permission: "active" } },
            ],
            provided_approvals: [],
          };
    return route.fulfill({ json: { rows: [row], more: false } });
  });
  await page.goto("/");
  const activity = page.getByRole("navigation", { name: "Recent activity" });
  await expect(activity).toBeVisible();
  await expect(activity.getByRole("link", { name: "Multisigs" })).toHaveCount(
    0,
  );
  if (isMobile) {
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page
      .getByRole("dialog")
      .getByText("Governance", { exact: true })
      .filter({ visible: true })
      .click();
  } else {
    await page.getByRole("button", { name: "More", exact: true }).click();
  }
  await page
    .getByRole("banner")
    .getByRole("link", { name: /Multisig proposals/ })
    .click();
  await expect(page.getByRole("main")).toBeFocused();
  const results = page.locator(".msig-scroll");
  await expect(
    results.getByText(isMobile ? "1 proposal" : "1", { exact: true }),
  ).toHaveCSS("color", "rgb(255, 255, 255)");
  await page.getByRole("link", { name: "Show Proposals" }).click();
  await expect(
    results.getByRole("link", { name: proposal_name }),
  ).toBeVisible();
  await expect(results.locator("tbody td").nth(2)).toHaveCSS(
    "color",
    "rgb(255, 255, 255)",
  );
  if (isMobile) {
    await page.setViewportSize({ width: 320, height: 740 });
    const actions = results
      .locator("tbody")
      .getByText("Actions", { exact: true });
    await expect(actions).toBeVisible();
    expect(
      await actions.evaluate((label) => {
        const range = document.createRange();
        range.selectNodeContents(label);
        return range.getClientRects().length;
      }),
    ).toBe(1);
    expect(
      await results.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
  await page.getByRole("link", { name: proposal_name }).click();
  await expect(page).toHaveURL("/msig/" + scope + "/" + proposal_name);
  const title =
    proposal_name + " | " + scope + " | Multisig proposals | WAX Explorer";
  await expect(page).toHaveTitle(title);
  await page.reload();
  await expect(page).toHaveTitle(title);
  await expect(page.getByText(scope + "@active")).toBeVisible();
  await page.getByText("Raw proposal").click();
  await expect(page.getByText("packed_transaction")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
