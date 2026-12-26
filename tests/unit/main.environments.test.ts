// @vitest-environment jsdom
// Boots under `?test&mock_data&view=environments`: the Software environments page, and the switch back to the
// benchmarks and forth again.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { compareVersions } from "../../src/lib/versions";
import { bootMain, dashboardShown, el, search } from "./helpers/mainHarness";

const rows = (id: string): string[][] =>
  [...el(id).querySelectorAll("tbody tr")].map((row) => [...row.children].map((cell) => cell.textContent));

const choose = (id: string, value: string): void => {
  const select = el<HTMLSelectElement>(id);
  select.value = value;
  select.dispatchEvent(new Event("change"));
};

beforeAll(async () => {
  await bootMain("?test&mock_data&view=environments");
  await dashboardShown();
});

describe("main.ts boot with ?view=environments", () => {
  it("shows the software environments page, wide, without the figures or their family switch", () => {
    expect(el("environments-page").hidden).toBe(false);
    expect(el("benchmarks-page").hidden).toBe(true);
    expect(el("family-switch").hidden).toBe(true);
    expect(el("page-link-environments").getAttribute("aria-current")).toBe("page");
    expect(el("page-link-benchmarks").hasAttribute("aria-current")).toBe(false);
    expect(document.body.dataset.page).toBe("environments");
    expect(document.title).toBe("Software environments · NWB Benchmarks Dashboard");
  });

  it("lists the search's environments one row each, named by their first run, marking changed versions", () => {
    const table = rows("environments-table");
    expect(table.map((row) => row[0])).toEqual(["2026-01-10", "2026-01-20"]);
    const [groups, headings] = [...el("environments-table").querySelectorAll("thead tr")];
    expect([...groups.children].map((cell) => [cell.textContent, (cell as HTMLTableCellElement).colSpan])).toEqual([
      ...Array.from({ length: 5 }, () => ["", 1]),
      ["Primary packages", 12],
    ]);
    const pynwb = [...headings.children].findIndex((cell) => cell.textContent === "PyNWB");
    const cells = [...el("environments-table").querySelectorAll("tbody tr")].map((row) => row.children[pynwb]);
    expect(cells.map((cell) => [cell.textContent, cell.classList.contains("changed")])).toEqual([
      ["3.1.2", false],
      ["4.2.0", true],
    ]);
    expect(el("environments-note").hidden).toBe(true);
  });

  it("compares the latest two, offering as To every environment but From, and lists every package where asked", () => {
    const options = (id: string): string[] => [...el<HTMLSelectElement>(id).options].map((option) => option.value);
    const packages = (): string[][] =>
      [...el("environments-compare-table").querySelectorAll("tbody tr:not(.comparison-section)")].map((row) =>
        [...row.children].map((cell) => cell.textContent),
      );
    expect(options("environments-compare-from")).toEqual(["test-b-environment", "test-a-environment"]);
    expect(options("environments-compare-to")).toEqual(["test-b-environment"]);
    expect([
      el<HTMLSelectElement>("environments-compare-from").value,
      el<HTMLSelectElement>("environments-compare-to").value,
    ]).toEqual(["test-a-environment", "test-b-environment"]);
    expect(packages()[0]).toEqual(["Python", "3.11.7→3.13.5", "↑ upgraded"]);
    expect(el("environments-compare-table").querySelector("th")?.textContent).toBe("Package");
    expect(
      [...el("environments-compare-table").querySelectorAll(".comparison-section th")].map((cell) => cell.textContent),
    ).toEqual(["Primary packages6"]);
    expect(el("environments-compare-summary").textContent).toBe("6 packages differ, 6 of them primary↑ 6 upgraded");
    expect(el("environments-compare-note").hidden).toBe(true);

    el("environments-compare-swap").click();
    expect(options("environments-compare-to")).toEqual(["test-a-environment"]);
    expect(packages()[0]).toEqual(["Python", "3.13.5→3.11.7", "↓ downgraded"]);

    choose("environments-compare-from", "test-a-environment");
    expect(packages()[0]).toEqual(["Python", "3.11.7→3.13.5", "↑ upgraded"]);

    const differing = packages().length;
    el("environments-compare-hide-same").click();
    expect(packages().length).toBeGreaterThan(differing);
    expect(el("environments-compare-table").querySelectorAll(".comparison-same").length).toBeGreaterThan(0);
    expect(el("environments-compare-summary").textContent).toMatch(/^7 packages, of which 6 differ, 6 of them primary/);
    el("environments-compare-hide-same").click();
    expect(packages().length).toBe(differing);
  });

  it("sorts the comparison under its section's row, and keeps the order for another pair", () => {
    const table = el("environments-compare-table");
    const sortBy = (column: number): void => [...table.querySelectorAll<HTMLElement>("thead button")][column].click();
    const column = (index: number): string[] =>
      rows("environments-compare-table")
        .slice(1)
        .map((row) => row[index]);
    el("environments-compare-hide-same").click();
    const own = rows("environments-compare-table");
    expect(own[0]).toEqual(["Primary packages7"]);

    sortBy(0);
    const ascending = column(0);
    expect(ascending).toEqual([...ascending].sort((a, b) => a.localeCompare(b)));
    expect(ascending).not.toEqual(own.slice(1).map(([name]) => name));
    expect(rows("environments-compare-table")[0]).toEqual(own[0]);
    sortBy(0);
    el("environments-compare-swap").click();
    expect(column(0)).toEqual([...ascending].reverse());
    expect(table.querySelector("th")?.getAttribute("aria-sort")).toBe("descending");
    el("environments-compare-swap").click();
    sortBy(0);
    expect(rows("environments-compare-table")).toEqual(own);

    sortBy(1);
    const older = column(1).map((versions) => versions.split("→")[0]);
    expect(older).toEqual([...older].sort(compareVersions));
    sortBy(2);
    expect(column(2)).toEqual(
      [...column(2)].sort((a, b) => a.replace(/^\W+/, "").localeCompare(b.replace(/^\W+/, ""))),
    );
    expect([...table.querySelectorAll("th[aria-sort]")].map((cell) => cell.textContent)).toEqual(["Change"]);
    sortBy(2);
    sortBy(2);
    el("environments-compare-hide-same").click();
  });

  it("asks for a wider search where only one environment can be compared", () => {
    search("environment:2026-01-20");
    expect(el("environments-compare-note").textContent).toBe(
      "Only one of the search's software environments has environment files: widen the search to compare two.",
    );
    expect(el<HTMLButtonElement>("environments-compare-tsv-btn").disabled).toBe(true);
    expect(el<HTMLButtonElement>("environments-compare-swap").disabled).toBe(true);
    expect(el("environments-compare-summary").hidden).toBe(true);
    expect(el("environments-compare-table").hidden).toBe(true);
    el("environments-compare-swap").click();
    search("");
    expect(el("environments-compare-note").hidden).toBe(true);
  });

  it("downloads either table", () => {
    const createObjectURL = vi.fn(() => "blob:x");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    el("environments-tsv-btn").click();
    el("environments-compare-tsv-btn").click();
    expect(click).toHaveBeenCalledTimes(2);
    click.mockRestore();
  });

  it("follows the search, and says so where it selects nothing", () => {
    search("machine:nobody");
    expect(el("environments-note").textContent).toBe("No records match the search.");
    expect(el<HTMLButtonElement>("environments-tsv-btn").disabled).toBe(true);
    expect(el("environments-compare-note").textContent).toBe(
      "None of the search's software environments has an environment file to compare.",
    );
    search("");
    expect(el("environments-note").hidden).toBe(true);
  });

  it("switches to the benchmarks in place, and back with the browser's Back", () => {
    el("page-link-benchmarks").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(window.location.search).toBe("?test&mock_data");
    expect(el("benchmarks-page").hidden).toBe(false);
    expect(el("environments-page").hidden).toBe(true);
    expect(el("family-switch").hidden).toBe(false);

    history.replaceState(null, "", "?test&mock_data&view=environments");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(el("environments-page").hidden).toBe(false);
  });

  it("leaves a click with a modifier to the browser", () => {
    let leftToBrowser: boolean | null = null;
    // Runs after the dashboard's own listener; it then stops the navigation jsdom cannot make.
    const record = (event: Event): void => {
      leftToBrowser = !event.defaultPrevented;
      event.preventDefault();
    };
    document.addEventListener("click", record);
    el("page-link-benchmarks").dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }),
    );
    document.removeEventListener("click", record);
    expect(leftToBrowser).toBe(true);
    expect(el("environments-page").hidden).toBe(false);
  });
});
