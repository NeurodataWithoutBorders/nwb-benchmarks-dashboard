// @vitest-environment jsdom
import { h } from "@brain-bbqs/ui";
import { describe, expect, it } from "vitest";
import { makeSortable, type Section } from "../../src/ui/sortable";

/** Rows of one number each, under a row with this title. */
function section(title: string, numbers: number[]): Section<number> {
  const heading = h("tr");
  heading.append(h("th", null, title));
  const lines = numbers.map((row) => {
    const tr = h("tr");
    tr.append(h("td", null, row));
    return { row, tr };
  });
  return { heading, lines };
}

describe("makeSortable", () => {
  it("fills the body with the sections, and sorts each under the row that heads it", () => {
    const table = h("table");
    table.append(h("thead"), h("tbody"));
    const heading = h("th", null, "Number");
    table.tHead?.append(heading);
    const shown = (): string[] => [...table.tBodies[0].rows].map((row) => row.textContent);
    makeSortable(h("div"), table, [heading], [(row: number) => row], [section("A", [3, 10, 2]), section("B", [9, 1])]);
    expect(shown()).toEqual(["A", "3", "10", "2", "B", "9", "1"]);
    const button = heading.querySelector("button");
    button?.click();
    expect(shown()).toEqual(["A", "2", "3", "10", "B", "1", "9"]);
    button?.click();
    expect(shown()).toEqual(["A", "10", "3", "2", "B", "9", "1"]);
    button?.click();
    expect(shown()).toEqual(["A", "3", "10", "2", "B", "9", "1"]);
  });

  it("names the button by its heading alone, the arrow hidden from a screen reader", () => {
    const table = h("table");
    table.append(h("thead"), h("tbody"));
    const heading = h("th", null, "Number");
    makeSortable(h("div"), table, [heading], [(row: number) => row], []);
    const button = heading.querySelector("button");
    expect([button?.type, button?.textContent, button?.querySelector("svg")?.getAttribute("aria-hidden")]).toEqual([
      "button",
      "Number",
      "true",
    ]);
  });
});
