// @vitest-environment jsdom
// Boots at `?manuscript`, the old link to the manuscript's figures, which leads to the search that
// selects them, on the parity fixture served as the published bundle.
import { beforeAll, describe, expect, it } from "vitest";
import { bootMain, dashboardShown, el, publishedBundleFetch } from "./helpers/mainHarness";
import { lastPlot } from "./helpers/plotly";
import { MANUSCRIPT_QUERY } from "../../src/lib/search";

beforeAll(async () => {
  await bootMain({ url: "?manuscript&q=machine%3Aignored", fetch: publishedBundleFetch() });
  await dashboardShown();
});

describe("main.ts boot at ?manuscript", () => {
  it("leads to the manuscript's search, in place of any search in the URL", () => {
    expect(window.location.search).toBe(
      "?manuscript=true&q=machine%3A87fee77%2Ca853f2f%2C16b244c+date%3A%3E%3D2025-11-01+date%3A%3C%3D2026-11-10+environment%3A2026-10-07",
    );
    expect(el("manuscript-toggle").getAttribute("aria-pressed")).toBe("true");
    expect(el<HTMLTextAreaElement>("search-input").value).toBe(MANUSCRIPT_QUERY);
    expect(el("manuscript-tooltip-text").textContent).toBe(
      "The search selects the records the manuscript draws its figures from, panels lettered.",
    );
  });

  it("draws the reference environment, and the dated ones where environments are compared, panels lettered", () => {
    const rankings = lastPlot(el("rankings-plot"));
    expect(rankings?.data.filter((trace) => trace.type === "heatmap")).toHaveLength(4);
    expect((rankings?.layout.annotations as { text: string }[]).map((annotation) => annotation.text)).toContain(
      "<b>d)</b>",
    );
    expect(el("rankings-note").hidden).toBe(true);
    const versions = lastPlot(el("versions-plot"));
    expect(JSON.stringify(versions?.layout.xaxis)).toContain("2026-10-07");
    expect(JSON.stringify(versions?.layout.xaxis)).toContain("2024-06-30");
    expect(el("versions-note").hidden).toBe(true);
  });

  it("goes back to every result from the toggle", () => {
    el("manuscript-toggle").click();
    expect(window.location.search).toBe("");
    expect(el<HTMLTextAreaElement>("search-input").value).toBe("");
    expect(el("manuscript-tooltip-text").textContent).toBe(
      "Searches for the records the NWB Benchmarks manuscript draws its figures from.",
    );
  });
});
