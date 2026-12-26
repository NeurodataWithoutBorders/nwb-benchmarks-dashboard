import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect, type Page } from "@playwright/test";

const PARITY_BUNDLE = resolve(process.cwd(), "tests/fixtures/parity-bundle.json.gz");

/** Serves the parity fixture as the published bundle, once `ready`: no `?test` injection holds the paper machine's
 * results. */
async function serveParityBundle(page: Page, ready: Promise<void> = Promise.resolve()): Promise<void> {
  await page.route("https://raw.githubusercontent.com/**/bundle.json.gz", async (route) => {
    await ready;
    await route.fulfill({ body: readFileSync(PARITY_BUNDLE), contentType: "application/octet-stream" });
  });
}

test.describe("the dashboard", () => {
  test("totals the results and draws every figure with Plotly", async ({ page }) => {
    await page.goto("/?test&mock_data");
    await expect(page.locator("#dashboard")).toBeVisible();
    await expect(page.locator("#load-card")).toBeHidden();
    await expect(page.locator("#summary-totals th")).toHaveText([
      "Records",
      "Machines",
      "Environments",
      "Benchmarks",
      "Test cases",
    ]);
    await expect(page.locator("#summary-updated")).toHaveText(/^Last updated \d{4}-\d{2}-\d{2}$/);
    for (const id of ["rankings", "traffic", "versions", "incremental"]) {
      await expect(page.locator(`#${id}-plot.js-plotly-plot .main-svg`).first()).toBeVisible();
    }
    await expect(page.locator("#rankings-plot")).toContainText("Remote File Opening");
    // Panels are lettered for the manuscript's search only.
    await expect(page.locator("#rankings-plot")).not.toContainText("a)");
  });

  test("shows a value on hover, and the modebar's downloads", async ({ page }) => {
    await page.goto("/?test&mock_data");
    const panel = page.locator("#rankings-plot .nsewdrag").first();
    const box = await panel.boundingBox();
    if (!box) throw new Error("the first heatmap has no drag area");
    await page.mouse.move(box.x + box.width / 6, box.y + 6);
    await expect(page.locator("#rankings-plot .hoverlayer")).toContainText("HDF5 remfile · Ecephys");
    await expect(page.locator('#rankings-plot [data-title="Download plot as SVG"]')).toHaveCount(1);
    await expect(page.locator('#rankings-plot [data-title="Share chart..."]')).toHaveCount(0);

    const svg = page.waitForEvent("download");
    await page.locator('#traffic-plot [data-title="Download plot as SVG"]').click({ force: true });
    const download = await svg;
    expect(download.suggestedFilename()).toBe("network-traffic-vs-runtime.svg");
    expect(readFileSync(await download.path(), "utf-8")).toContain("<svg");
  });

  test("narrows every figure from the search, suggesting keys and values, and keeps it in the address", async ({
    page,
  }) => {
    await page.goto("/?test&mock_data");
    const input = page.locator("#search-input");
    await input.click();
    await expect(page.locator("#search-suggestions")).toBeVisible();
    await input.pressSequentially("enviro");
    await expect(page.locator("#search-suggestions [role=option]").first()).toContainText("environment:");
    await input.press("ArrowDown");
    await input.press("Enter");
    await expect(input).toHaveValue("environment:");
    await input.pressSequentially("test-a");
    await input.press("ArrowDown");
    await input.press("Enter");
    await expect(page).toHaveURL(/q=environment%3A/);
    await expect(page.locator("#versions-note")).toContainText("single software environment");
    await expect(page.locator("#incremental-note")).toContainText("No incremental slicing results");

    await page.reload();
    await expect(page.locator("#search-input")).toHaveValue(/^environment:/);
    await expect(page.locator("#versions-note")).toContainText("single software environment");
    await page.locator("#search-input").fill("");
    await page.locator("#search-input").press("Enter");
    // The mock environments are none of the paper's dated ones, so the comparison draws the search's.
    await expect(page.locator("#versions-note")).toContainText("None of the paper's dated environments");
    await expect(page).toHaveURL(/\?test&mock_data$/);
  });

  test("includes the outliers at the button beside the results' switch, and leaves them out again", async ({
    page,
  }) => {
    await page.goto("/?test&mock_data");
    const button = page.getByRole("button", { name: "Include 3 outliers" });
    const cases = page.locator("#summary-totals td").last();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    const without = Number((await cases.innerText()).replace(",", ""));
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(cases).toHaveText((without + 3).toLocaleString("en-US"));
    await expect(page.locator("#search-input")).toHaveValue("exclusions:off");
    await expect(page).toHaveURL(/q=exclusions%3Aoff/);
    await button.press("Space");
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect(cases).toHaveText(without.toLocaleString("en-US"));
    await expect(page).not.toHaveURL(/exclusions/);
  });

  test("redraws a figure for the settings behind its gear, and switches it to a table", async ({ page }) => {
    await page.goto("/?test&mock_data");
    await expect(page.locator("#versions-benchmark")).toBeHidden();
    await page.locator("#versions-settings-btn").click();
    await page.locator("#versions-benchmark").selectOption("time_remote_slicing");
    await expect(page.locator("#versions-plot")).toContainText("first slice read");
    await page.keyboard.press("Escape");
    await expect(page.locator("#versions-settings")).toBeHidden();
    await expect(page.locator("#incremental-plot")).toContainText("log scale");
    await page.locator("#incremental-settings-btn").click();
    await expect(page.locator("#incremental-scale option").first()).toHaveText("Logarithmic");
    await page.locator("#incremental-scale").selectOption("linear");
    await expect(page.locator("#incremental-plot")).not.toContainText("log scale");
    await page.locator("#incremental-card h2").click();
    await expect(page.locator("#incremental-settings")).toBeHidden();

    await page.locator("label[for=rankings-view-table]").click();
    await expect(page.locator("#rankings-plot")).toBeHidden();
    await expect(page.locator("#rankings-table tbody tr").first()).toBeVisible();
    const tsv = page.waitForEvent("download");
    await page.locator("#rankings-tsv-btn").click();
    expect((await tsv).suggestedFilename()).toBe("method-rankings.tsv");
    await page.locator("label[for=rankings-view-plot]").click();
    await expect(page.locator("#rankings-plot .main-svg").first()).toBeVisible();
  });

  test("sorts a table by the heading clicked, or reached and pressed with the keyboard", async ({ page }) => {
    await page.goto("/?test&mock_data");
    await page.locator("label[for=rankings-view-table]").click();
    const table = page.locator("#rankings-table");
    /** The cells of the column under a heading, top to bottom. */
    const column = (index: number): Promise<string[]> =>
      table.locator(`tbody td:nth-child(${index + 1})`).allInnerTexts();
    const labels = await table.locator("thead th").allInnerTexts();
    const mean = labels.indexOf("Mean (s)");
    const modality = labels.indexOf("Modality");
    const own = await column(modality);
    const bySize = (await column(mean)).map(Number).sort((a, b) => a - b);

    const byMean = table.getByRole("button", { name: "Mean (s)", exact: true });
    await byMean.click();
    await expect(table.getByRole("columnheader", { name: "Mean (s)" })).toHaveAttribute("aria-sort", "ascending");
    expect((await column(mean)).map(Number)).toEqual(bySize);
    await byMean.press("Enter");
    await expect(table.getByRole("columnheader", { name: "Mean (s)" })).toHaveAttribute("aria-sort", "descending");
    expect((await column(mean)).map(Number)).toEqual([...bySize].reverse());
    await expect(byMean).toBeFocused();

    // Another figure setting draws the card again; the table stays sorted.
    await page.locator("#rankings-settings-btn").click();
    await page.locator("#rankings-scale").selectOption({ index: 1 });
    await expect(table.locator("th[aria-sort]")).toHaveText("Mean (s)");
    expect((await column(mean)).map(Number)).toEqual([...bySize].reverse());

    await byMean.press("Space");
    await expect(table.locator("th[aria-sort]")).toHaveCount(0);
    expect(await column(modality)).toEqual(own);
  });

  test("keeps the heading the keyboard is on out from under the column held in view", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto("/?test&mock_data&view=environments");
    const headings = page.locator("#environments-table .sort-btn");
    const held = await headings.first().boundingBox();
    if (!held) throw new Error("the table has no first column");
    await headings.last().focus();
    for (let index = (await headings.count()) - 2; index > 0; index--) {
      await page.keyboard.press("Shift+Tab");
      await expect(headings.nth(index)).toBeFocused();
      const box = await headings.nth(index).boundingBox();
      expect(box?.x ?? 0).toBeGreaterThanOrEqual(held.x + held.width - 1);
    }
  });

  test("shows part of the heading the keyboard is on beside the column held in view, on a narrow page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto("/?test&mock_data&view=environments");
    const table = page.locator("#environments-table");
    const headings = table.locator(".sort-btn");
    // First, since it waits for the table, whose box is null until its page shows.
    const held = await headings.first().boundingBox();
    const view = await table.boundingBox();
    if (!held || !view) throw new Error("the table has no first column");
    await headings.first().focus();
    for (let index = 1; index < (await headings.count()); index++) {
      await page.keyboard.press("Tab");
      await expect(headings.nth(index)).toBeFocused();
      const box = await headings.nth(index).boundingBox();
      if (!box) throw new Error("the heading is not drawn");
      const shown = Math.min(box.x + box.width, view.x + view.width) - Math.max(box.x, held.x + held.width);
      expect(shown).toBeGreaterThan(1);
    }
  });

  test("leaves a table scrolled across as the keyboard reaches a link in the column held in view", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto("/?test&mock_data&view=machines");
    const table = page.locator("#machines-table");
    const scrolled = (): Promise<number> => table.evaluate((box) => box.scrollLeft);
    await table.locator(".sort-btn").last().focus();
    const before = await scrolled();
    expect(before).toBeGreaterThan(0);
    await page.keyboard.press("Tab");
    await expect(table.locator("tbody a").first()).toBeFocused();
    expect(await scrolled()).toBe(before);
  });

  test("finishes two draws of one figure begun at once, drawing the later", async ({ page }) => {
    // A page that freezes never answers, so do not wait out the default half minute for it.
    test.setTimeout(15_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto("/?test&mock_data");
    await expect(page.locator("#incremental-plot")).toContainText("log scale");
    await page.locator("#incremental-scale").evaluate((select: HTMLSelectElement) => {
      for (const scale of ["log", "linear"]) {
        select.value = scale;
        select.dispatchEvent(new Event("change"));
      }
    });
    await expect(page.locator("#incremental-plot")).not.toContainText("log scale");
    await expect(page.locator("#incremental-plot")).toContainText("Cumulative time (s)");
    expect(errors).toEqual([]);
  });

  test("switches to the software environments page and back, keeping the search", async ({ page }) => {
    await page.goto("/?test&mock_data&q=environment%3A2026-01-20");
    await expect(page.locator("#rankings-plot.js-plotly-plot .main-svg").first()).toBeVisible();
    await page.locator("#page-link-environments").click();
    await expect(page).toHaveURL(/\?test&mock_data&q=environment%3A2026-01-20&view=environments$/);
    await expect(page).toHaveTitle("Software environments · NWB Benchmarks Dashboard");
    await expect(page.locator("#benchmarks-page")).toBeHidden();
    await expect(page.locator("#environments-table tbody tr")).toHaveCount(1);
    await expect(page.locator("#environments-table tbody tr td").first()).toHaveText("2026-01-20");
    // The page is wider than the figures', for a column per primary package.
    const width = (await page.locator("main").boundingBox())?.width ?? 0;
    expect(width).toBeGreaterThan(1120);

    await page.goBack();
    await expect(page).toHaveURL(/\?test&mock_data&q=environment%3A2026-01-20$/);
    await expect(page.locator("#environments-page")).toBeHidden();
    await expect(page.locator("#rankings-plot.js-plotly-plot .main-svg").first()).toBeVisible();
  });

  test("opens the machines page from the header's count, keeping the search", async ({ page }) => {
    await page.goto("/?test&mock_data&q=environment%3A2026-01-20");
    await expect(page.locator("#rankings-plot.js-plotly-plot .main-svg").first()).toBeVisible();
    await page.locator('#summary-totals a[title="Show these machines"]').click();
    await expect(page).toHaveURL(/\?test&mock_data&q=environment%3A2026-01-20&view=machines$/);
    await expect(page).toHaveTitle("Machines · NWB Benchmarks Dashboard");
    await expect(page.locator("#benchmarks-page")).toBeHidden();
    await expect(page.locator("#page-link-machines")).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#machines-table tbody tr")).toHaveCount(1);
    await expect(page.locator("#machines-table tbody tr td").first()).toHaveText("TestInjectionMachine");

    await page.goBack();
    await expect(page.locator("#machines-page")).toBeHidden();
    await expect(page.locator("#rankings-plot.js-plotly-plot .main-svg").first()).toBeVisible();
  });

  test("shows the manuscript's figures from the header, and leaves them for a search", async ({ page }) => {
    await serveParityBundle(page);
    await page.goto("/");
    // From here on the dashboard answers the button; the next test clicks it earlier.
    await expect(page.locator("#dashboard")).toBeVisible();
    const toggle = page.locator("#manuscript-toggle");
    const tooltip = page.locator("#manuscript-tooltip");
    await expect(tooltip).toBeHidden();
    await toggle.hover();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toHaveText("Search for the exact combination of records used in the official manuscript.");
    await toggle.click();
    await expect(page).toHaveURL(/\?manuscript=true&q=machine%3A87fee77.*environment%3A2026-10-07$/);
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#family-switch")).toBeHidden();
    await expect(tooltip).toHaveText(
      "The search selects the records the manuscript draws its figures from, panels lettered.",
    );
    await expect(page.locator("#search-input")).toHaveValue(
      "machine:87fee77,a853f2f,16b244c date:2025-11-01..2026-11-10 environment:2026-10-07",
    );
    await expect(page.locator("#rankings-plot")).toContainText("a)");
    await expect(page.locator("#versions-plot")).toContainText("2024-06-30");

    await page.locator("#search-input").fill("pynwb:3");
    await page.locator("#search-input").press("Enter");
    await expect(page).toHaveURL(/\?q=pynwb%3A3$/);
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#family-switch")).toBeVisible();
    await expect(page.locator("#rankings-plot")).not.toContainText("a)");

    // The old bare link leads to the same search.
    await page.goto("/?manuscript");
    await expect(page).toHaveURL(/\?manuscript=true&q=machine%3A87fee77.*environment%3A2026-10-07$/);
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
  });

  test("keeps a click on the manuscript button made while the results load", async ({ page }) => {
    let arrive = (): void => {};
    await serveParityBundle(page, new Promise((resolve) => (arrive = resolve)));
    await page.goto("/");
    const toggle = page.locator("#manuscript-toggle");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#load-card")).toBeVisible();
    arrive();
    await expect(page).toHaveURL(/\?manuscript=true&q=machine%3A87fee77.*environment%3A2026-10-07$/);
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#rankings-plot")).toContainText("a)");
  });

  test("draws the results kept from the last visit, and says so when newer ones cannot be checked for", async ({
    page,
  }) => {
    await serveParityBundle(page);
    await page.goto("/");
    await expect(page.locator("#dashboard")).toBeVisible();

    await page.unroute("https://raw.githubusercontent.com/**/bundle.json.gz");
    await page.route("https://raw.githubusercontent.com/**/bundle.json.gz", (route) => route.abort());
    // Records whether the loading card is ever on screen, from the first frame of the next page.
    await page.addInitScript(() => {
      const watch = (): void => {
        const card = document.getElementById("load-card");
        if (card && !card.hidden) document.documentElement.dataset.loadCardShown = "";
        requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
    });
    await page.reload();
    await expect(page.locator("#dashboard")).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-load-card-shown");
    await expect(page.locator("#summary-note")).toContainText(/^Showing the results saved on \d{4}-\d{2}-\d{2}/);
  });

  test("reports a failed download, and refreshes the results in place", async ({ page }) => {
    await page.goto("/?test&load_error");
    await expect(page.locator("#load-error")).toContainText("test injection");
    await expect(page.locator("#retry-load-btn")).toBeVisible();

    await serveParityBundle(page);
    await page.goto("/");
    await expect(page.locator("#dashboard")).toBeVisible();
    const refreshed = page.waitForRequest((request) => request.url().endsWith("/dist/bundle.json.gz"));
    await page.locator("#refresh-btn").click();
    await refreshed;
    await expect(page.locator("#refresh-btn")).toBeEnabled();
    await expect(page.locator("#load-card")).toBeHidden();
  });
});
