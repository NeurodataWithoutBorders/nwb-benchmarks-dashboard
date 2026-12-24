// A figure's numbers as a table (its card's Table view, and the keyboard and screen-reader route to
// every value a hover shows) and as a TSV download.

import { h } from "@brain-bbqs/ui";
import { isMissing, toTsv, type CellValue, type Column } from "../lib/tsv";
import { formatG } from "../lib/format";
import { makeSortable } from "./sortable";

function display(value: CellValue): string {
  if (isMissing(value)) return "–";
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : formatG(value, 4);
  if (typeof value === "boolean") return value ? "yes" : "no";
  return value;
}

/** Whether a column holds only numbers where it holds anything, so its heading lines up with them. */
function isNumeric<T>(column: Column<T>, rows: readonly T[]): boolean {
  const values = rows.map(column.value).filter((value) => value !== null && value !== undefined);
  return values.length > 0 && values.every((value) => typeof value === "number");
}

/** A row over the headings that names each run of columns sharing a group, blank over the others. */
function groupRow<T>(columns: readonly Column<T>[]): HTMLTableRowElement {
  const row = h("tr", "group-row");
  for (let start = 0; start < columns.length;) {
    const group = columns[start].group;
    let end = start + 1;
    while (group && columns[end]?.group === group) end++;
    const cell = h("th", group ? "group" : null, group ?? "");
    if (end - start > 1) cell.colSpan = end - start;
    row.append(cell);
    start = end;
  }
  return row;
}

/** Puts the rows into a table inside `container`, replacing what it held, sorted by the column it was sorted by. */
export function fillTable<T>(container: HTMLElement, columns: readonly Column<T>[], rows: readonly T[]): void {
  const grouped = columns.some((column) => column.group);
  const numeric = columns.map((column) => isNumeric(column, rows));
  const table = h("table", grouped ? "data-table grouped" : "data-table");
  const head = h("tr");
  const classesOf = (column: Column<T>, index: number, ...more: string[]): string | null =>
    [numeric[index] ? "num" : "", column.className ?? "", ...more].filter(Boolean).join(" ") || null;
  const headings = columns.map((column, index) => h("th", classesOf(column, index), column.label));
  head.append(...headings);
  table.append(h("thead"), h("tbody"));
  if (grouped) table.tHead?.append(groupRow(columns));
  table.tHead?.append(head);
  const lines = rows.map((row) => {
    const tr = h("tr");
    for (const [index, column] of columns.entries()) {
      const value = column.value(row);
      const text = column.format ? column.format(value) : display(value);
      const cell = h(
        "td",
        classesOf(
          column,
          index,
          typeof value === "number" && !numeric[index] ? "num" : "",
          column.highlight?.(row) ? "changed" : "",
        ),
      );
      const href = column.link?.(row);
      if (href) {
        const link = h("a", null, text);
        link.href = href;
        link.target = "_blank";
        link.rel = "noopener";
        cell.append(link);
      } else cell.textContent = text;
      tr.append(cell);
    }
    return { row, tr };
  });
  makeSortable(
    container,
    table,
    headings,
    columns.map((column) => column.value),
    [{ lines }],
  );
  container.replaceChildren(table);
}

/** Saves text as a file through a temporary link. */
export function downloadText(filename: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = h("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function downloadTsv<T>(filename: string, columns: readonly Column<T>[], rows: readonly T[]): void {
  downloadText(filename, toTsv(columns, rows), "text/tab-separated-values");
}
