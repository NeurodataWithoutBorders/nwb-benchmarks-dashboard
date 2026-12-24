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

  test("opens a copied address at the same tables, and goes back and forward between a card's views", async ({
    page,
    context,
  }) => {
    await page.goto("/?test&mock_data");
    await page.locator("label[for=traffic-view-table]").click();
    await page.locator("#traffic-settings-btn").click();
    await page.locator("#traffic-metric").selectOption("amount_downloaded_in_bytes");
    await page.keyboard.press("Escape");
    await page.locator("label[for=versions-view-changes]").click();
    await page.locator("#versions-settings-btn").click();
    await page.locator("#versions-axis").selectOption("pynwb");
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(
      /\?test&mock_data&traffic-view=table&traffic-metric=amount_downloaded_in_bytes&versions-view=changes&versions-axis=pynwb$/,
    );

    const copy = await context.newPage();
    await copy.goto(page.url());
    for (const id of ["traffic-table", "versions-changes-table"]) {
      await expect(copy.locator(`#${id}`)).toBeVisible();
      expect(await copy.locator(`#${id}`).innerText()).toBe(await page.locator(`#${id}`).innerText());
    }
    await expect(copy.locator("#traffic-metric")).toHaveValue("amount_downloaded_in_bytes");
    await expect(copy.locator("#rankings-plot .main-svg").first()).toBeVisible();
    await copy.close();

    await page.goBack();
    await expect(page.locator("#versions-plot .main-svg").first()).toBeVisible();
    await expect(page.locator("#versions-view-plot")).toBeChecked();
    await expect(page.locator("#traffic-table")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\?test&mock_data$/);
    await expect(page.locator("#traffic-plot .main-svg").first()).toBeVisible();
    await page.goForward();
    await page.goForward();
    await expect(page.locator("#versions-changes-table")).toBeVisible();
    await expect(page.locator("#traffic-table")).toBeVisible();
    await expect(page.locator("#versions-axis")).toHaveValue("pynwb");
  });

  test("opens a copied address at the same comparison of environments", async ({ page, context }) => {
    await page.goto("/?test&mock_data&view=environments");
    await page.locator("#environments-compare-swap").click();
    await page.locator("#environments-compare-hide-same").click();
    await expect(page).toHaveURL(
      /&view=environments&compare-from=test-b-environment&compare-to=test-a-environment&compare-hide-unchanged=false$/,
    );
    const copy = await context.newPage();
    await copy.goto(page.url());
    await expect(copy.locator("#environments-compare-table")).toContainText("2026-01-20 → 2026-01-10");
    expect(await copy.locator("#environments-compare-card").innerText()).toBe(
      await page.locator("#environments-compare-card").innerText(),
    );
    await expect(copy.locator("#environments-compare-hide-same")).not.toBeChecked();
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
