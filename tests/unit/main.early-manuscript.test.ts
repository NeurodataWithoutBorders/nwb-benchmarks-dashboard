// @vitest-environment jsdom
// Clicks the header's manuscript button while the results are still downloading, then lets them arrive.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { MANUSCRIPT_QUERY } from "../../src/lib/search";
import { bootMain, dashboardShown, el, publishedBundleFetch } from "./helpers/mainHarness";
import { lastPlot } from "./helpers/plotly";

let arrive = (): void => {};
const held = new Promise<void>((resolve) => (arrive = resolve));
const published = publishedBundleFetch();

beforeAll(async () => {
  await bootMain({ fetch: (...request) => held.then(() => published(...request)) });
});

describe("main.ts boot with a click on the manuscript button while the results load", () => {
  it("shows the button as on at once", () => {
    el("manuscript-toggle").click();
    expect(el("dashboard").hidden).toBe(true);
    expect(el("manuscript-toggle").getAttribute("aria-pressed")).toBe("true");
    expect(window.location.search).toBe("?manuscript=true");
  });

  it("takes it back on a second click, also once the dashboard's own code has arrived", async () => {
    await vi.dynamicImportSettled();
    for (const state of ["false", "true"]) {
      el("manuscript-toggle").click();
      expect(el("manuscript-toggle").getAttribute("aria-pressed")).toBe(state);
    }
    expect(window.location.search).toBe("?manuscript=true");
  });

  it("opens with the manuscript's figures once the results are in", async () => {
    arrive();
    await dashboardShown();
    expect(el<HTMLTextAreaElement>("search-input").value).toBe(MANUSCRIPT_QUERY);
    expect(window.location.search).toMatch(/^\?manuscript=true&q=machine%3A87fee77/);
    expect(el("manuscript-toggle").getAttribute("aria-pressed")).toBe("true");
    expect(JSON.stringify(lastPlot(el("rankings-plot"))?.layout.annotations)).toContain("<b>a)</b>");
  });

  it("answers the button as usual from then on", () => {
    el("manuscript-toggle").click();
    expect(window.location.search).toBe("");
    expect(el("manuscript-toggle").getAttribute("aria-pressed")).toBe("false");
    el("manuscript-toggle").click();
    expect(window.location.search).toMatch(/^\?manuscript=true&q=machine%3A87fee77/);
  });
});
