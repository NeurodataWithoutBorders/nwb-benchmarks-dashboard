// @vitest-environment jsdom
// Boots under `?test&mock_data&view=machines`: the Machines page, reached too from the header's count.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { bootMain, dashboardShown, el, search } from "./helpers/mainHarness";
import { plotCount, plotCounts } from "./helpers/plotly";

const rows = (id: string): string[][] =>
  [...el(id).querySelectorAll("tbody tr")].map((row) => [...row.children].map((cell) => cell.textContent));

const countLink = (title: string): HTMLAnchorElement => {
  const link = el("summary-totals").querySelector<HTMLAnchorElement>(`a[title="${title}"]`);
  if (!link) throw new Error(`no count links to "${title}"`);
  return link;
};

const open = (page: string): void => {
  el(`page-link-${page}`).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
};

beforeAll(async () => {
  await bootMain("?test&mock_data&view=machines");
  await dashboardShown();
});

describe("main.ts boot with ?view=machines", () => {
  it("shows the machines page, wide, without the figures or their family switch", () => {
    expect(el("machines-page").hidden).toBe(false);
    expect(el("benchmarks-page").hidden).toBe(true);
    expect(el("environments-page").hidden).toBe(true);
    expect(el("family-switch").hidden).toBe(true);
    expect(el("page-link-machines").getAttribute("aria-current")).toBe("page");
    expect(document.body.dataset.page).toBe("machines");
    expect(document.title).toBe("Machines · NWB Benchmarks Dashboard");
  });

  it("lists the search's machine with its hardware, linked to its file on GitHub", () => {
    expect(rows("machines-table")).toEqual([
      [
        "TestInjectionMachine",
        "test-injection-machine",
        expect.stringMatching(/^\d+$/) as unknown as string,
        expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) as unknown as string,
        expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) as unknown as string,
        "TestOS-1.0-x86_64",
        "Test Injection CPU",
        "8",
        "32",
        "–",
        "–",
      ],
    ]);
    expect(el("machines-table").querySelector("a")?.href).toBe(
      "https://github.com/NeurodataWithoutBorders/nwb-benchmarks-results/blob/HEAD/machines/machine-test-injection-machine.json",
    );
    expect(el("machines-note").hidden).toBe(true);
  });

  it("downloads the table as TSV", () => {
    const createObjectURL = vi.fn(() => "blob:x");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    el("machines-tsv-btn").click();
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it("follows the search, and says so where it selects nothing", () => {
    search("machine:nobody");
    expect(el("machines-note").textContent).toBe("No records match the search.");
    expect(el<HTMLButtonElement>("machines-tsv-btn").disabled).toBe(true);
    search("");
    expect(el("machines-note").hidden).toBe(true);
  });

  it("opens the environments and machines pages from the header's counts, keeping the search", () => {
    expect(countLink("Show these software environments").href).toMatch(/\?test&mock_data&view=environments$/);
    countLink("Show these software environments").dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );
    expect(window.location.search).toBe("?test&mock_data&view=environments");
    expect(el("environments-page").hidden).toBe(false);
    expect(el("machines-page").hidden).toBe(true);
    countLink("Show these machines").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(window.location.search).toBe("?test&mock_data&view=machines");
    expect(el("machines-page").hidden).toBe(false);
  });

  it("draws the figures when their page opens, and again on coming back only for another search or theme", () => {
    expect(plotCounts()).toEqual([0, 0, 0, 0]);
    open("benchmarks");
    expect(el("benchmarks-page").hidden).toBe(false);
    expect(plotCounts()).toEqual([1, 1, 1, 1]);
    open("machines");
    open("benchmarks");
    expect(plotCounts()).toEqual([1, 1, 1, 1]);
    open("machines");
    search("environment:test-a");
    open("benchmarks");
    expect(plotCounts()).toEqual([2, 2, 2, 2]);
    // So are the theme's colors, changed while another page showed.
    open("machines");
    el("theme-toggle").click();
    open("benchmarks");
    expect(plotCounts()).toEqual([3, 3, 3, 3]);
    open("machines");
    el("theme-toggle").click();
    search("");
  });

  it("keeps the plot behind a table over a visit to another page, unless what it draws from changed", () => {
    /** Leaves the Benchmarks page with the incremental card's table showing, and comes back to its plot. */
    const visit = (change: () => void): number => {
      open("benchmarks");
      const before = plotCount(el("incremental-plot"));
      el<HTMLInputElement>("incremental-view-table").click();
      open("machines");
      change();
      open("benchmarks");
      expect(plotCount(el("incremental-plot"))).toBe(before);
      el<HTMLInputElement>("incremental-view-plot").click();
      return plotCount(el("incremental-plot")) - before;
    };
    expect(visit(() => {})).toBe(0);
    expect(visit(() => search("environment:test-a"))).toBe(1);
    expect(visit(() => el("theme-toggle").click())).toBe(1);
    el("theme-toggle").click();
    search("");
  });
});
