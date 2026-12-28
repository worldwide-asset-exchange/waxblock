import { expect, type Locator } from "@playwright/test";

import { test } from "./providers";

const logoUrl = "https://logos.example.org/oversized.svg";

test.beforeEach(async ({ page }) => {
  await page.route(logoUrl, (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600"><rect width="1200" height="600"/></svg>',
    }),
  );
  await page.route("**/api/v1/producers", (route) =>
    route.fulfill({
      json: {
        producers: [
          { owner: "testguild", rank: 1, weighted_votes: 9000, logo: logoUrl },
        ],
      },
    }),
  );
  await page.route("**/api/v1/proxies", (route) =>
    route.fulfill({
      json: [
        {
          account: "testproxy",
          rank: 1,
          proxied_eos: 5000,
          vote_count: 10,
          producer_count: 3,
          logo_256: logoUrl,
        },
      ],
    }),
  );
});

async function expectLogo(cell: Locator, size: number) {
  const logo = cell.locator("img");
  await logo.scrollIntoViewIfNeeded();
  await expect(logo).toHaveJSProperty("naturalWidth", 1200);
  expect(await logo.boundingBox()).toMatchObject({ width: size, height: size });
  await expect(logo).toHaveCSS("object-fit", "contain");
}

test("navigate to Guilds from the header and switch to the proxy rankings", async ({
  page,
  isMobile,
}) => {
  await page.goto("/portfolio");
  const guilds = page.locator("header").getByRole("link", { name: /^Guilds/ });
  if (isMobile) {
    const drawer = page.getByRole("dialog", { name: "Menu" });
    await page.getByRole("button", { name: "Open navigation" }).tap();
    await drawer.getByText("Analytics", { exact: true }).tap();
    await guilds.tap();
    await expect(drawer).toBeHidden();
  } else {
    const more = page.getByRole("button", { name: "More", exact: true });
    await more.click();
    await guilds.click();
    await expect(more).toHaveAttribute("aria-expanded", "false");
  }
  await expect(page).toHaveURL("/#guilds");
  // Check the landing position before any interaction can scroll the page.
  const guild = page.getByRole("cell", { name: "testguild" });
  await expect(guild).toBeVisible();
  const heading = page.getByRole("heading", { name: "Guild rankings" });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const header = await page.locator("header").boundingBox();
  expect((await heading.boundingBox()).y).toBeGreaterThanOrEqual(
    header.y + header.height,
  );
  const tabs = page.getByRole("navigation", { name: "Recent activity" });
  await expect(tabs.getByRole("link", { name: "Guilds" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expectLogo(guild, 26);
  await tabs.getByRole("link", { name: "Proxies" }).click();
  await expect(page).toHaveURL("/#proxies");
  await expectLogo(page.getByRole("cell", { name: "testproxy" }), 30);
  const guildsTab = tabs.getByRole("link", { name: "Guilds" });
  await guildsTab.press("Enter");
  await expect(page).toHaveURL("/#guilds");
  await expect(guildsTab).toBeFocused();
});

test("oversized logos stay contained beside the voting controls", async ({
  page,
}) => {
  await page.goto("/wallet/vote");
  await page
    .getByRole("button", { name: "Login" })
    .and(page.locator("input"))
    .click();
  await expectLogo(page.getByRole("cell", { name: "testguild" }), 30);
  const vote = page.getByRole("button", { name: "Vote for testguild" });
  await vote.click();
  await expect(vote).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Proxies" }).click();
  await expectLogo(page.getByRole("cell", { name: "testproxy" }), 30);
  await page.getByText("Proxy", { exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /Selected Proxy testproxy/ }),
  ).toBeVisible();
});
