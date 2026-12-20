// @vitest-environment jsdom
// Boots under `?test&mock_data&view=environments`: the Software environments page, and the switch back to the
// benchmarks and forth again.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { bootMain, dashboardShown, el, search } from "./helpers/mainHarness";

const rows = (id: string): string[][] =>
  [...el(id).querySelectorAll("tbody tr")].map((row) => [...row.children].map((cell) => cell.textContent));

const choose = (id: string, value: string): void => {
  const select = el<HTMLSelectElement>(id);
  select.value = value;
  select.dispatchEvent(new Event("change"));
};

const pick = (id: string): void => {
  const radio = el<HTMLInputElement>(id);
  radio.checked = true;
  radio.dispatchEvent(new Event("change"));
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
    const pynwb = [...el("environments-table").querySelectorAll("th")].findIndex(
      (cell) => cell.textContent === "PyNWB",
    );
    const cells = [...el("environments-table").querySelectorAll("tbody tr")].map((row) => row.children[pynwb]);
    expect(cells.map((cell) => [cell.textContent, cell.classList.contains("changed")])).toEqual([
      ["3.1.2", false],
      ["4.2.0", true],
    ]);
    expect(el("environments-note").hidden).toBe(true);
  });

  it("compares the latest two, offering as To every environment but From, and lists every package where asked", () => {
    const options = (id: string): string[] => [...el<HTMLSelectElement>(id).options].map((option) => option.value);
    expect(options("environments-compare-from")).toEqual(["test-a-environment", "test-b-environment"]);
    expect(options("environments-compare-to")).toEqual(["test-b-environment"]);
    expect([
      el<HTMLSelectElement>("environments-compare-from").value,
      el<HTMLSelectElement>("environments-compare-to").value,
    ]).toEqual(["test-a-environment", "test-b-environment"]);
    expect(rows("environments-compare-table")[0]).toEqual(["python", "yes", "3.11.7", "3.13.5"]);
    expect(el("environments-compare-note").hidden).toBe(true);
    expect(el("environments-compare-table").querySelectorAll("td.changed")).toHaveLength(0);

    choose("environments-compare-from", "test-b-environment");
    expect(options("environments-compare-to")).toEqual(["test-a-environment"]);
    expect(rows("environments-compare-table")[0]).toEqual(["python", "yes", "3.13.5", "3.11.7"]);

    const differing = rows("environments-compare-table").length;
    pick("environments-compare-all");
    expect(rows("environments-compare-table").length).toBeGreaterThan(differing);
    expect(el("environments-compare-table").querySelectorAll("td.changed").length).toBeGreaterThan(0);
    pick("environments-compare-differing");
    choose("environments-compare-from", "test-a-environment");
  });

  it("asks for a wider search where only one environment can be compared", () => {
    search("environment:2026-01-20");
    expect(el("environments-compare-note").textContent).toBe(
      "Only one of the search's software environments has environment files: widen the search to compare two.",
    );
    expect(el<HTMLButtonElement>("environments-compare-tsv-btn").disabled).toBe(true);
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
