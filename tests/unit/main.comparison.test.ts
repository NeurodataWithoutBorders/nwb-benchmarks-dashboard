// @vitest-environment jsdom
// Boots at a copied address that holds the pair of software environments compared, on the parity fixture, which
// has four to choose from.
import { beforeAll, describe, expect, it } from "vitest";
import { ENVIRONMENT_TIMEPOINTS } from "../../src/lib/curation";
import { bootMain, dashboardShown, el, publishedBundleFetch, search } from "./helpers/mainHarness";

const [JUNE_2024, JUNE_2025, SEPTEMBER, OCTOBER] = ["2024-06-30", "2025-06-30", "2025-09-01", "2026-10-07"].map(
  (day) => ENVIRONMENT_TIMEPOINTS[day],
);
/** The other file of the 2026-10-07 environment, whose packages are the same. */
const OCTOBER_TWIN = "e833ef393e1bef9cf9915915b1604a87c7b004dc";

beforeAll(async () => {
  await bootMain({
    url: `?view=environments&compare-from=${OCTOBER_TWIN}&compare-to=${JUNE_2024}&compare-hide-unchanged=false`,
    fetch: publishedBundleFetch(),
  });
  await dashboardShown();
});

/** The pair compared, by its selects and by the heading of its table. */
function pair(): string[] {
  const chosen = ["from", "to"].map((side) => {
    const [option] = el<HTMLSelectElement>(`environments-compare-${side}`).selectedOptions;
    return option.text;
  });
  expect(el("environments-compare-table").querySelectorAll("thead th")[1].textContent).toBe(chosen.join(" → "));
  return chosen;
}

const unchanged = (): number => el("environments-compare-table").querySelectorAll(".comparison-same").length;
const params = (): URLSearchParams => new URLSearchParams(window.location.search);
const choose = (id: string, value: string): void => {
  const select = el<HTMLSelectElement>(id);
  select.value = value;
  select.dispatchEvent(new Event("change"));
};

describe("main.ts boot at an address with a comparison of environments", () => {
  it("compares its pair, either named by any of its files, and lists every package", () => {
    expect(pair()).toEqual(["2026-10-07", "2024-06-30"]);
    expect(el<HTMLInputElement>("environments-compare-hide-same").checked).toBe(false);
    expect(unchanged()).toBeGreaterThan(0);
  });

  it("keeps the pair chosen and the unchanged packages' switch in the address", () => {
    el("environments-compare-hide-same").click();
    expect(unchanged()).toBe(0);
    expect(params().has("compare-hide-unchanged")).toBe(false);
    choose("environments-compare-to", JUNE_2025);
    expect(pair()).toEqual(["2026-10-07", "2025-06-30"]);
    expect([params().get("compare-from"), params().get("compare-to")]).toEqual([OCTOBER, JUNE_2025]);
    el("environments-compare-swap").click();
    expect([params().get("compare-from"), params().get("compare-to")]).toEqual([JUNE_2025, OCTOBER]);
    choose("environments-compare-from", JUNE_2024);
    expect([params().get("compare-from"), params().get("compare-to")]).toEqual([JUNE_2024, OCTOBER]);
  });

  it("compares the latest two while the search leaves the pair out, and the pair again after", () => {
    search("environment:2025-06-30,2025-09-01");
    expect(pair()).toEqual(["2025-06-30", "2025-09-01"]);
    search("");
    expect(pair()).toEqual(["2024-06-30", "2026-10-07"]);
  });

  it("compares the latest two where the address names no pair", () => {
    history.replaceState(null, "", "?view=environments");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(pair()).toEqual(["2025-09-01", "2026-10-07"]);
    expect(el<HTMLSelectElement>("environments-compare-from").value).toBe(SEPTEMBER);
    expect(window.location.search).toBe("?view=environments");
  });
});
