// The order a table's rows take when one of its headings is clicked.

import { isMissing, type CellValue } from "./tsv";

type SortDirection = "ascending" | "descending";

/** The column a table is sorted by, counted from the left, and which way. */
export interface TableSort {
  column: number;
  direction: SortDirection;
}

/** What a click on a column's heading sorts by next: ascending, descending, then the table's own order. No column
 * gives that one back: the changes across versions, for one, start with the largest up or down. */
export function nextSort(current: TableSort | undefined, column: number): TableSort | undefined {
  if (current?.column !== column) return { column, direction: "ascending" };
  return current.direction === "ascending" ? { column, direction: "descending" } : undefined;
}

/** Runs of digits by their value, so version 3.9 comes before 3.13, and in one language wherever the page is read. */
const TEXT_ORDER = new Intl.Collator("en", { numeric: true });

type Filled = NonNullable<CellValue>;

/** Numbers by size, "no" before "yes", text as TEXT_ORDER has it, and any text after the numbers. */
function compareValues(a: Filled, b: Filled): number {
  if (typeof a === "string" && typeof b === "string") return TEXT_ORDER.compare(a, b);
  if (typeof a === "string" || typeof b === "string") return typeof a === "string" ? 1 : -1;
  return Number(a > b) - Number(a < b);
}

/** The rows by a value of each. Empty ones come last in either direction, and ties keep the order they came in. */
export function sortRows<T>(rows: readonly T[], value: (row: T) => CellValue, direction: SortDirection): T[] {
  const filled: { row: T; key: Filled }[] = [];
  const empty: T[] = [];
  for (const row of rows) {
    const key = value(row);
    if (isMissing(key) || key === "") empty.push(row);
    else filled.push({ row, key });
  }
  const sign = direction === "ascending" ? 1 : -1;
  filled.sort((a, b) => sign * compareValues(a.key, b.key));
  return [...filled.map(({ row }) => row), ...empty];
}
