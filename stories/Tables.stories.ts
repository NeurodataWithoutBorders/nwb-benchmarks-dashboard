// A table as it comes and sorted either way, in both themes; the page snapshots show one off, in light.
import { fillTable } from "../src/ui/table";
import type { Column } from "../src/lib/tsv";
import { withCard, withTheme } from "./utils";

interface Row {
  method: string;
  runs: number;
  mean: number | null;
}

const COLUMNS: Column<Row>[] = [
  { label: "Method", value: (row) => row.method },
  { label: "Runs", value: (row) => row.runs },
  { label: "Mean (s)", value: (row) => row.mean },
];

const ROWS: Row[] = [
  { method: "HDF5 remfile", runs: 9, mean: 0.694 },
  { method: "HDF5 ROS3", runs: 10, mean: null },
  { method: "LINDI", runs: 10, mean: 0.0636 },
  { method: "Zarr", runs: 8, mean: 1.21 },
];

/** The table after this many clicks on its last heading. */
function meanClicked(clicks: number): HTMLElement {
  const container = document.createElement("div");
  container.className = "data-table-wrapper";
  fillTable(container, COLUMNS, ROWS);
  for (let click = 0; click < clicks; click++) container.querySelector<HTMLElement>("th:last-child button")?.click();
  return withCard(container);
}

function story(name: string, theme: "light" | "dark", clicks: number) {
  return { name, render: () => withTheme(theme, () => meanClicked(clicks)) };
}

export default {
  title: "Tables",
};

export const OwnOrder = story("The table's own order", "light", 0);
export const OwnOrderDark = story("The table's own order (dark)", "dark", 0);
export const Ascending = story("Sorted ascending", "light", 1);
export const AscendingDark = story("Sorted ascending (dark)", "dark", 1);
export const Descending = story("Sorted descending", "light", 2);
export const DescendingDark = story("Sorted descending (dark)", "dark", 2);
