// Tab-separated values for a table, as its "Download TSV" button saves them.

export type CellValue = string | number | boolean | null | undefined;

export interface Column<T> {
  label: string;
  value: (row: T) => CellValue;
  /** How the on-page table shows the value; the TSV always carries it in full. */
  format?: (value: CellValue) => string;
  /** Whether the on-page table marks the row's value, as one that changed from the one before it. A table sorted by a
   * column shows no marks, since other rows then come before. */
  highlight?: (row: T) => boolean;
  /** A heading the on-page table spans over this column and its neighbours with the same group. */
  group?: string;
  /** Where the on-page table's cell links to, in a new tab; the TSV carries the value alone. */
  link?: (row: T) => string | null;
  /** A class for the on-page table's heading and cells in this column, as one whose text wraps. */
  className?: string;
}

/** Whether a cell has no value to show. */
export function isMissing(value: CellValue): value is null | undefined {
  return value === null || value === undefined || (typeof value === "number" && Number.isNaN(value));
}

function tsvCell(value: CellValue): string {
  if (isMissing(value)) return "";
  const text = String(value);
  // Quoted as CSV quotes, so pandas' read_csv(sep="\t") reads back a tab or line break inside a value.
  return /["\t\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toTsv<T>(columns: readonly Column<T>[], rows: readonly T[]): string {
  const lines = [columns.map((column) => tsvCell(column.label)).join("\t")];
  for (const row of rows) lines.push(columns.map((column) => tsvCell(column.value(row))).join("\t"));
  return `${lines.join("\n")}\n`;
}
