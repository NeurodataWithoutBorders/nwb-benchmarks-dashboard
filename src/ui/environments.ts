// The Software environments page: the search's environments one row each, and two of them compared,
// package by package.

import { h } from "@brain-bbqs/ui";
import type { Database } from "../lib/database";
import {
  comparisonNote,
  differenceColumns,
  environmentColumns,
  packageDifferences,
  selectedEnvironments,
  type EnvironmentSummary,
} from "../lib/environmentDetails";
import type { Dataset } from "../lib/filters";
import type { EnvironmentsElements } from "./elements";
import { downloadTsv, fillTable } from "./table";

function setNote(note: HTMLElement, text: string | null): void {
  note.hidden = text === null;
  note.textContent = text ?? "";
}

/** Fills a select with the environments, keeping its choice where it is still among them. */
function fillChoices(select: HTMLSelectElement, environments: readonly EnvironmentSummary[], fallback: string): void {
  const keep = environments.some((each) => each.id === select.value) ? select.value : fallback;
  select.replaceChildren(
    ...environments.map((each) => {
      const option = h("option", null, each.name);
      option.value = each.id;
      return option;
    }),
  );
  select.value = keep;
}

export interface EnvironmentsPage {
  /** Shows the environments a search selects. */
  render: (db: Database, data: Dataset) => void;
}

export function createEnvironmentsPage(els: EnvironmentsElements): EnvironmentsPage {
  let db: Database | null = null;
  /** Those of the search's environments whose files the results hold: the others have no packages to compare. */
  let comparable: EnvironmentSummary[] = [];

  /** The To list holds every comparable environment but the one chosen as From. */
  function fillTo(): void {
    const choices = comparable.filter((each) => each.id !== els.compareFrom.value);
    fillChoices(els.compareTo, choices, choices.at(-1)?.id ?? "");
  }

  function renderComparison(): void {
    const from = comparable.find((each) => each.id === els.compareFrom.value);
    const to = comparable.find((each) => each.id === els.compareTo.value);
    const all = els.compareAll.checked;
    const rows = db && from && to ? packageDifferences(db, from, to, { all }) : [];
    const columns = differenceColumns(from?.name ?? "From", to?.name ?? "To", all);
    fillTable(els.compareTable, columns, rows);
    els.compareTsvBtn.disabled = rows.length === 0;
    els.compareTsvBtn.onclick = () => downloadTsv("software-environment-packages.tsv", columns, rows);
    setNote(els.compareNote, comparisonNote(comparable.length, rows.length));
  }

  els.compareFrom.addEventListener("change", () => {
    fillTo();
    renderComparison();
  });
  for (const control of [els.compareTo, els.compareDiffering, els.compareAll])
    control.addEventListener("change", renderComparison);

  function render(loaded: Database, data: Dataset): void {
    db = loaded;
    const environments = selectedEnvironments(data);
    comparable = environments.filter((each) => each.files.length > 0);
    const columns = environmentColumns(environments);
    fillTable(els.table, columns, environments);
    els.tsvBtn.disabled = environments.length === 0;
    els.tsvBtn.onclick = () => downloadTsv("software-environments.tsv", columns, environments);
    setNote(els.note, environments.length ? null : "No records match the search.");
    // Keep the pair being compared while the search still holds it; otherwise compare the latest two.
    const latest = comparable.at(-1)?.id ?? "";
    fillChoices(els.compareFrom, comparable, comparable.at(-2)?.id ?? latest);
    fillTo();
    renderComparison();
  }

  return { render };
}
