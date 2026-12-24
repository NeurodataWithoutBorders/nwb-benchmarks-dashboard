import { test, expect } from "@chromatic-com/playwright";
import type { Page } from "@playwright/test";
import { expectNoHorizontalOverflow, forEachViewport } from "@brain-bbqs/test-utils/playwright";

// forEachViewport registers each state once per viewport, sized and named in the title, since
// Chromatic keys a capture by the test's title alone.

forEachViewport(test, "Main page - loading", async ({ page }) => {
  // Held part-way through the download (see src/lib/testInjection.ts), so the capture never races it.
  await page.goto("/?test&freeze_loading");
  await expect(page.locator("#load-status")).toContainText("793 KB");
  await expectNoHorizontalOverflow(page);
});

forEachViewport(test, "Main page - load failed", async ({ page }) => {
  await page.goto("/?test&load_error");
  await expect(page.locator("#load-error")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

forEachViewport(test, "Main page - dashboard", async ({ page }) => {
  // The synthesized bundle is built from fixed formulas and a seeded generator (see
  // src/lib/mockBundle.ts), so the figures are the same on every run.
  await page.goto("/?test&mock_data");
  for (const id of ["rankings", "traffic", "versions", "incremental"]) {
    await expect(page.locator(`#${id}-plot.js-plotly-plot .main-svg`).first()).toBeVisible();
  }
  await expectNoHorizontalOverflow(page);
});

forEachViewport(test, "Main page - dashboard, nothing selected", async ({ page }) => {
  await page.goto("/?test&mock_data&q=machine%3Anobody");
  await expect(page.locator("#rankings-note")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

forEachViewport(test, "Main page - search suggestions", async ({ page }) => {
  await page.goto("/?test&mock_data");
  await page.locator("#search-input").click();
  await page.locator("#search-input").pressSequentially("environment:");
  await expect(page.locator("#search-suggestions [role=option]").first()).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

forEachViewport(test, "Main page - manuscript button explained", async ({ page }) => {
  await page.goto("/?test&mock_data");
  // The header is up before the dashboard, so hovering alone can capture the loading card still showing.
  await expect(page.locator("#load-card")).toBeHidden();
  await page.locator("#manuscript-toggle").hover();
  await expect(page.locator("#manuscript-tooltip")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

forEachViewport(test, "Main page - figure settings open", async ({ page }) => {
  await page.goto("/?test&mock_data");
  await page.locator("#traffic-settings-btn").click();
  await expect(page.locator("#traffic-settings")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

/** The page does not scroll sideways, and nothing reaches past its right edge but what a table's own scrolling
 * box clips: expectNoHorizontalOverflow counts those too, as it looks at each element's box alone. */
async function expectNoOverflowBesideScrollingTables(page: Page): Promise<void> {
  const { scrollWidth, clientWidth, offenders } = await page.evaluate(() => {
    const root = document.documentElement;
    const offenders = [...document.querySelectorAll("body *")]
      .filter((el) => !el.closest(".data-table-wrapper > *") && !(el instanceof SVGElement && el.ownerSVGElement))
      .filter((el) => {
        const { width, right } = el.getBoundingClientRect();
        return width > 0 && right > root.clientWidth + 1;
      })
      .map((el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}`);
    return { scrollWidth: root.scrollWidth, clientWidth: root.clientWidth, offenders };
  });
  expect(offenders, `Elements past the right edge of the ${clientWidth}px viewport`).toEqual([]);
  expect(scrollWidth, `Page scrolls sideways at ${clientWidth}px`).toBeLessThanOrEqual(clientWidth + 1);
}

forEachViewport(test, "Main page - sorted table", async ({ page }) => {
  await page.goto("/?test&mock_data");
  await page.locator("label[for=rankings-view-table]").click();
  await page.locator("#rankings-table").getByRole("button", { name: "Mean (s)", exact: true }).click();
  await expect(page.locator("#rankings-table th[aria-sort=ascending]")).toBeVisible();
  await expectNoOverflowBesideScrollingTables(page);
});

forEachViewport(test, "Machines page", async ({ page }) => {
  await page.goto("/?test&mock_data&view=machines");
  await expect(page.locator("#machines-table tbody tr").first()).toBeVisible();
  // A column per hardware detail is wider than a phone: the table scrolls across in its own box.
  await expectNoOverflowBesideScrollingTables(page);
});

forEachViewport(test, "Software environments page", async ({ page }) => {
  await page.goto("/?test&mock_data&view=environments");
  await expect(page.locator("#environments-table tbody tr").first()).toBeVisible();
  await expect(page.locator("#environments-compare-table tbody tr").first()).toBeVisible();
  // A column per primary package is wider than a phone: the table scrolls across in its own box.
  await expectNoOverflowBesideScrollingTables(page);
});
