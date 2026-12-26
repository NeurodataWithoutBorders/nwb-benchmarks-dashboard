// Headings that sort their table: each a button, so the keyboard reaches it, with the order in the heading's
// `aria-sort` for a screen reader and in the button's arrow for the eye.

import { button, svgEl } from "@brain-bbqs/ui";
import { nextSort, sortRows, type TableSort } from "../lib/tableSort";
import type { CellValue } from "../lib/tsv";

/** What each table is sorted by, kept by its container: a table drawn again, as for another search, stays sorted. */
const sorts = new WeakMap<HTMLElement, TableSort>();

/** Both ways the column can be sorted; the stylesheet leaves only the current one once it is. */
function sortIcon(): SVGSVGElement {
  const icon = svgEl("svg", { class: "sort-icon", viewBox: "0 0 10 14", "aria-hidden": "true" });
  icon.append(
    svgEl("path", { class: "sort-up", d: "M2 5.5 5 2.5 8 5.5" }),
    svgEl("path", { class: "sort-down", d: "M2 8.5 5 11.5 8 8.5" }),
  );
  return icon;
}

/** Table rows that sort among themselves, each with what it shows, under the row that heads them if one does. */
export interface Section<T> {
  heading?: HTMLTableRowElement;
  lines: { row: T; tr: HTMLTableRowElement }[];
}

/** Makes a table's headings buttons that sort it, each by the value at its place in `values`, and fills its body
 * from the sections. A click moves the rows already there, so the button keeps the focus. */
export function makeSortable<T>(
  container: HTMLElement,
  table: HTMLTableElement,
  headings: readonly HTMLTableCellElement[],
  values: readonly ((row: T) => CellValue)[],
  sections: readonly Section<T>[],
): void {
  function arrange(): void {
    const sort = sorts.get(container);
    headings.forEach((heading, column) => {
      if (sort?.column === column) heading.setAttribute("aria-sort", sort.direction);
      else heading.removeAttribute("aria-sort");
    });
    table.classList.toggle("sorted", sort !== undefined);
    for (const { heading, lines } of sections) {
      if (heading) table.tBodies[0].append(heading);
      const sorted = sort ? sortRows(lines, ({ row }) => values[sort.column](row), sort.direction) : lines;
      for (const { tr } of sorted) table.tBodies[0].append(tr);
    }
  }
  headings.forEach((heading, column) => {
    const control = button("sort-btn", heading.textContent);
    control.append(sortIcon());
    control.addEventListener("click", () => {
      const next = nextSort(sorts.get(container), column);
      if (next) sorts.set(container, next);
      else sorts.delete(container);
      arrange();
    });
    heading.replaceChildren(control);
  });
  arrange();
}
