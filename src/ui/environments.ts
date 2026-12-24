// The Software environments page: the search's environments one row each, and two of them compared,
// package by package. The address holds the pair compared once a reader has chosen it.

import { h } from "@brain-bbqs/ui";
import type { Database } from "../lib/database";
import {
  CHANGES,
  changeCounts,
  comparisonFromSearch,
  comparisonNote,
  comparisonSummary,
  differenceColumns,
  environmentColumns,
  hideUnchangedSearch,
  packageDifferences,
  pairSearch,
  selectedEnvironments,
  type EnvironmentSummary,
  type PackageDifference,
} from "../lib/environmentDetails";
import { packageLabel } from "../lib/environments";
import type { Dataset } from "../lib/filters";
import type { Address } from "./address";
import type { EnvironmentsElements } from "./elements";
import { NO_MATCHES, setNote } from "./notes";
import { fillSelect } from "./select";
import { downloadTsv, fillTable } from "./table";

/** Fills a select with the environments, newest first, and chooses the one `wanted` names, where it is among them.
 * Any of its files' IDs names it, as the one it goes by can change when another file joins it. */
function fillChoices(
  select: HTMLSelectElement,
  environments: readonly EnvironmentSummary[],
  wanted: string | null,
  fallback: string,
): void {
  const keep = environments.find((each) => wanted !== null && each.files.includes(wanted))?.id ?? fallback;
  const newestFirst = [...environments].reverse();
  fillSelect(
    select,
    newestFirst.map((each) => [each.id, each.name]),
    keep,
  );
}

const CHANGE_MARKS: Record<PackageDifference["change"], string> = {
  upgraded: "↑",
  downgraded: "↓",
  added: "+",
  removed: "−",
  changed: "~",
  same: "",
};

/** How the comparison writes a package: Python and the primary ones as the table of environments heads them. */
function packageName(row: PackageDifference): string {
  return row.primary ? packageLabel(row.name) : row.name;
}

/** A package's versions as old → new, the arrow coloured by the change; one version where it did not change. */
function versionsCell(row: PackageDifference): HTMLTableCellElement {
  const cell = h("td", "comparison-versions");
  if (row.change === "same") {
    cell.append(h("span", "version-same", row.from));
    return cell;
  }
  cell.append(
    h(row.change === "removed" ? "s" : "span", "version-old", row.from ?? "–"),
    h("span", `version-arrow change-${row.change}`, "→"),
    h("strong", "version-new", row.to ?? "–"),
  );
  return cell;
}

/** The comparison: a section for the primary packages and one for the rest, each package's versions in one column. */
function fillComparison(container: HTMLElement, rows: readonly PackageDifference[], from: string, to: string): void {
  const table = h("table", "data-table comparison-table");
  const head = h("tr");
  head.append(h("th", null, "Package"), h("th", null, `${from} → ${to}`), h("th", null, "Change"));
  table.append(h("thead"), h("tbody"));
  table.tHead?.append(head);
  const sections: [string, PackageDifference[]][] = [
    ["Primary packages", rows.filter((row) => row.primary)],
    ["Other packages", rows.filter((row) => !row.primary)],
  ];
  for (const [title, members] of sections) {
    if (members.length === 0) continue;
    const heading = h("th", null, title);
    heading.colSpan = 3;
    heading.append(h("span", "comparison-count", String(members.length)));
    const section = h("tr", "comparison-section");
    section.append(heading);
    table.tBodies[0].append(section);
    for (const row of members) {
      const tr = h("tr", row.change === "same" ? "comparison-same" : null);
      const change = h("td", "comparison-change");
      change.append(h("span", `change-badge change-${row.change}`, `${CHANGE_MARKS[row.change]} ${row.change}`.trim()));
      tr.append(h("td", "comparison-package", packageName(row)), versionsCell(row), change);
      table.tBodies[0].append(tr);
    }
  }
  container.replaceChildren(table);
}

/** How many packages differ, then a chip for each kind of change there is. */
function fillSummary(summary: HTMLElement, rows: readonly PackageDifference[]): void {
  summary.hidden = rows.length === 0;
  const counts = changeCounts(rows);
  summary.replaceChildren(
    h("strong", null, comparisonSummary(rows)),
    ...CHANGES.filter((change) => counts[change] > 0).map((change) =>
      h("span", `change-chip change-${change}`, `${CHANGE_MARKS[change]} ${counts[change]} ${change}`),
    ),
  );
}

interface EnvironmentsPage {
  /** Shows the environments a search selects. */
  render: (db: Database, data: Dataset) => void;
}

export function createEnvironmentsPage(els: EnvironmentsElements, address: Address): EnvironmentsPage {
  let db: Database | null = null;
  /** Those of the search's environments whose files the results hold: the others have no packages to compare. */
  let comparable: EnvironmentSummary[] = [];

  /** The To list holds every comparable environment but the one chosen as From. */
  function fillTo(wanted: string | null): void {
    const choices = comparable.filter((each) => each.id !== els.compareFrom.value);
    fillChoices(els.compareTo, choices, wanted, choices.at(-1)?.id ?? "");
  }

  /** Compares the pair just chosen, and keeps it in the address. */
  function showPair(): void {
    address.write(pairSearch(els.compareFrom.value, els.compareTo.value, address.search()));
    renderComparison();
  }

  function renderComparison(): void {
    const from = comparable.find((each) => each.id === els.compareFrom.value);
    const to = comparable.find((each) => each.id === els.compareTo.value);
    const all = !els.compareHideSame.checked;
    const rows = db && from && to ? packageDifferences(db, from, to, { all }) : [];
    const [fromName, toName] = [from?.name ?? "From", to?.name ?? "To"];
    const columns = differenceColumns(fromName, toName);
    if (rows.length) fillComparison(els.compareTable, rows, fromName, toName);
    else els.compareTable.replaceChildren();
    els.compareTable.hidden = rows.length === 0;
    fillSummary(els.compareSummary, rows);
    els.compareTsvBtn.disabled = rows.length === 0;
    els.compareTsvBtn.onclick = () => downloadTsv("software-environment-packages.tsv", columns, rows);
    setNote(els.compareNote, comparisonNote(comparable.length, rows.length));
  }

  els.compareFrom.addEventListener("change", () => {
    fillTo(els.compareTo.value);
    showPair();
  });
  els.compareTo.addEventListener("change", showPair);
  els.compareSwap.addEventListener("click", () => {
    const [from, to] = [els.compareFrom.value, els.compareTo.value];
    if (!from || !to) return;
    els.compareFrom.value = to;
    fillTo(from);
    showPair();
  });
  els.compareHideSame.addEventListener("change", () => {
    address.write(hideUnchangedSearch(els.compareHideSame.checked, address.search()));
    renderComparison();
  });

  function render(loaded: Database, data: Dataset): void {
    db = loaded;
    const environments = selectedEnvironments(data);
    comparable = environments.filter((each) => each.files.length > 0);
    const columns = environmentColumns(environments);
    fillTable(els.table, columns, environments);
    els.tsvBtn.disabled = environments.length === 0;
    els.tsvBtn.onclick = () => downloadTsv("software-environments.tsv", columns, environments);
    setNote(els.note, environments.length ? null : NO_MATCHES);
    // Compare the address's pair while the search holds both; otherwise the latest two.
    const { from, to, hideUnchanged } = comparisonFromSearch(address.search());
    const held = [from, to].every((id) => id !== null && comparable.some((each) => each.files.includes(id)));
    const latest = comparable.at(-1)?.id ?? "";
    fillChoices(els.compareFrom, comparable, held ? from : null, comparable.at(-2)?.id ?? latest);
    fillTo(held ? to : null);
    els.compareHideSame.checked = hideUnchanged;
    els.compareSwap.disabled = comparable.length < 2;
    renderComparison();
  }

  return { render };
}
