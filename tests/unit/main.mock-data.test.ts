// @vitest-environment jsdom
// Boots under `?test&mock_data`: the synthesized bundle stands in for the published one at the
// fetch, and, holding none of the paper's machine, the dashboard starts from every result.
import { beforeAll, describe, expect, it, vi } from "vitest";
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

  it("sets the search's software environments side by side, named by their first run", () => {
    const headings = [...el("environments-packages-table").querySelectorAll("th")].map((cell) => cell.textContent);
    expect(headings).toEqual(["", "2026-01-10", "2026-01-20"]);
    const pynwb = [...el("environments-packages-table").querySelectorAll("tbody tr")].find(
      (row) => row.firstElementChild?.textContent === "PyNWB",
    );
    expect([...(pynwb?.children ?? [])].map((cell) => [cell.textContent, cell.classList.contains("changed")])).toEqual([
      ["PyNWB", false],
      ["3.1.2", false],
      ["4.2.0", true],
    ]);
    expect(el("environments-note").hidden).toBe(true);
    expect(el("environments-compare-view").hidden).toBe(true);
  });

  it("compares the latest two environments, and asks for two different ones", () => {
    const compare = el<HTMLInputElement>("environments-view-compare");
    compare.checked = true;
    compare.dispatchEvent(new Event("change"));
    expect(el("environments-packages-view").hidden).toBe(true);
    expect(el("environments-compare-view").hidden).toBe(false);
    expect([
      el<HTMLSelectElement>("environments-compare-from").value,
      el<HTMLSelectElement>("environments-compare-to").value,
    ]).toEqual(["test-a-environment", "test-b-environment"]);
    const rows = [...el("environments-compare-table").querySelectorAll("tbody tr")].map((row) =>
      [...row.children].map((cell) => cell.textContent),
    );
    expect(rows[0]).toEqual(["python", "yes", "3.11.7", "3.13.5"]);
    expect(el<HTMLButtonElement>("environments-compare-csv-btn").disabled).toBe(false);

    const createObjectURL = vi.fn(() => "blob:x");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    el("environments-packages-csv-btn").click();
    el("environments-compare-csv-btn").click();
    expect(click).toHaveBeenCalledTimes(2);
    click.mockRestore();

    const to = el<HTMLSelectElement>("environments-compare-to");
    to.value = "test-a-environment";
    to.dispatchEvent(new Event("change"));
    expect(el("environments-note").textContent).toBe("Choose two different environments to compare.");
    expect(el("environments-compare-table").querySelectorAll("tbody tr")).toHaveLength(0);
    expect(el<HTMLButtonElement>("environments-compare-csv-btn").disabled).toBe(true);

    const packages = el<HTMLInputElement>("environments-view-packages");
    packages.checked = true;
    packages.dispatchEvent(new Event("change"));
    expect(el("environments-note").hidden).toBe(true);
    expect(el("environments-packages-view").hidden).toBe(false);
  });

  it("keeps the mock data on a refresh", async () => {
    el("refresh-btn").click();
    await vi.waitFor(() => expect(el<HTMLButtonElement>("refresh-btn").disabled).toBe(false));
    expect(el("summary-note").hidden).toBe(true);
  });
});
