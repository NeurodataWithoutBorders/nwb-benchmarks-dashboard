// @vitest-environment jsdom
// Boots under `?test&mock_data`: the synthesized bundle stands in for the published one at the
// fetch, and, holding none of the paper's machine, the dashboard starts from every result.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { MOCK_OUTLIERS } from "../../src/lib/mockBundle";
import { bootMain, dashboardShown, el } from "./helpers/mainHarness";
import { lastPlot } from "./helpers/plotly";

let fetched: { calls: unknown[] } | null = null;

beforeAll(async () => {
  const booted = await bootMain("?test&mock_data");
  fetched = booted.fetch;
  await dashboardShown();
});

describe("main.ts boot with ?test&mock_data", () => {
  it("never reaches the network", () => {
    expect(fetched?.calls).toEqual([]);
  });

  it("starts from all results, not the manuscript's search", () => {
    expect(el<HTMLTextAreaElement>("search-input").placeholder).toMatch(/^Search every record/);
    expect(el("manuscript-toggle").getAttribute("aria-pressed")).toBe("false");
    expect(window.location.search).toBe("?test&mock_data");
  });

  it("fills every figure", () => {
    for (const id of ["rankings", "traffic", "versions", "incremental"]) {
      expect(lastPlot(el(`${id}-plot`))?.data.length).toBeGreaterThan(0);
    }
    expect(el("rankings-note").hidden).toBe(true);
    expect(el("traffic-note").hidden).toBe(true);
  });

  it("offers its outliers, left out to start with", () => {
    const toggle = el("outliers-toggle");
    expect([toggle.hidden, toggle.textContent]).toEqual([false, `Include ${MOCK_OUTLIERS.length} outliers`]);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
  });

  it("draws the search's environments where it holds none of the paper's dated ones, and says so", () => {
    for (const id of ["versions", "incremental"]) {
      expect(el(`${id}-note`).textContent).toBe(
        "None of the paper's dated environments match the search, so this draws the search's own.",
      );
    }
    const environments = el<HTMLSelectElement>("versions-environments");
    environments.value = "searched";
    environments.dispatchEvent(new Event("change"));
    expect(el("versions-note").hidden).toBe(true);
  });

  it("shows the benchmarks page, with a link to the software environments that keeps the address's params", () => {
    expect(el("benchmarks-page").hidden).toBe(false);
    expect(el("environments-page").hidden).toBe(true);
    expect(el("page-link-benchmarks").getAttribute("aria-current")).toBe("page");
    expect(el<HTMLAnchorElement>("page-link-environments").href).toMatch(
      /\?test&mock_data&versions-environments=searched&view=environments$/,
    );
    expect(document.title).toBe("NWB Benchmarks Dashboard");
  });

  it("keeps the mock data on a refresh", async () => {
    el("refresh-btn").click();
    await vi.waitFor(() => expect(el<HTMLButtonElement>("refresh-btn").disabled).toBe(false));
    expect(el("summary-note").hidden).toBe(true);
  });
});
