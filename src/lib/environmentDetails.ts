// What the Software environments page shows: the environments a search selects, one row each, with the
// versions of Python and every primary package in each, and the packages of any two compared.

import type { Column } from "./tsv";
import { PACKAGES_OF_INTEREST } from "./curation";
import { UNKNOWN, type Database } from "./database";
import { HEADLINE_PACKAGES, environmentGroupLabel, packageLabel } from "./environments";
import type { Dataset } from "./filters";
import { withParam } from "./url";
import { compareVersions } from "./versions";

export interface EnvironmentSummary {
  /** The software environment's ID, or the environment ID of runs whose environment file is missing. */
  id: string;
  name: string;
  /** Whether it is one of the paper's dated environments. */
  dated: boolean;
  /** The day it is named for: the paper's date, else its first run's. */
  date: string;
  /** The selected runs in it. */
  records: number;
  /** The operating systems of the machines that ran it, among the selected runs. */
  systems: string[];
  /** Its environment files' IDs; none where the runs name a file the results do not hold. */
  files: string[];
  pythonVersion: string | null;
  /** The release of each primary package it has. */
  packages: Record<string, string>;
}

/** A software environment as its first selected run finds it, before counting its runs. */
function summaryOf(db: Database, id: string, timestamp: string): EnvironmentSummary {
  const group = db.environmentGroups.get(id);
  if (!group) {
    const date = timestamp.slice(0, 10);
    return {
      id,
      name: environmentGroupLabel(group, id),
      dated: false,
      date,
      records: 0,
      systems: [],
      files: [],
      pythonVersion: null,
      packages: {},
    };
  }
  return {
    id,
    name: group.label,
    dated: group.timepoint !== null,
    date: group.timepoint ?? group.firstRun ?? timestamp.slice(0, 10),
    records: 0,
    systems: [],
    files: group.environmentIds,
    pythonVersion: group.pythonVersion,
    packages: group.packages,
  };
}

/** The selected software environments in time order: the paper's by its date, the others by their first run. */
export function selectedEnvironments(dataset: Dataset): EnvironmentSummary[] {
  const byId = new Map<string, EnvironmentSummary>();
  for (const run of dataset.runs) {
    let summary = byId.get(run.environmentGroupId);
    if (!summary)
      byId.set(run.environmentGroupId, (summary = summaryOf(dataset.db, run.environmentGroupId, run.timestamp)));
    summary.records++;
    const system = dataset.db.machines.get(run.machineId)?.system ?? UNKNOWN;
    if (!summary.systems.includes(system)) summary.systems = [...summary.systems, system].sort();
  }
  return [...byId.values()].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

/** Python, then the primary packages, those the paper names an environment by first. */
export const VERSION_KEYS = [
  "python",
  ...HEADLINE_PACKAGES,
  ...PACKAGES_OF_INTEREST.filter((name) => !HEADLINE_PACKAGES.includes(name)),
];

function versionOf(environment: EnvironmentSummary, key: string): string | null {
  return key === "python" ? environment.pythonVersion : (environment.packages[key] ?? null);
}

/** For each environment, the versions that differ from the last environment before it whose files say. */
export function changedVersions(environments: readonly EnvironmentSummary[]): Map<EnvironmentSummary, Set<string>> {
  const changed = new Map<EnvironmentSummary, Set<string>>();
  let previous: EnvironmentSummary | null = null;
  for (const each of environments) {
    // Without its files an environment's versions are unknown rather than absent: neither mark it nor compare with it.
    if (each.files.length === 0) continue;
    const before = previous;
    changed.set(
      each,
      new Set(before ? VERSION_KEYS.filter((key) => versionOf(each, key) !== versionOf(before, key)) : []),
    );
    previous = each;
  }
  return changed;
}

function namedFor(environment: EnvironmentSummary): string {
  if (environment.dated) return "the paper's date";
  return environment.files.length ? "its first run" : "its ID (no file)";
}

/** One row per environment: its name, where and how often it ran, then its Python and each primary package,
 * marked where it changed from the environment before. */
export function environmentColumns(environments: readonly EnvironmentSummary[]): Column<EnvironmentSummary>[] {
  const changed = changedVersions(environments);
  return [
    { label: "Environment", value: (each) => each.name },
    { label: "Named for", value: namedFor },
    { label: "Records", value: (each) => each.records },
    { label: "Operating systems", value: (each) => each.systems.join(", ") },
    { label: "Files", value: (each) => each.files.length },
    ...VERSION_KEYS.map((key): Column<EnvironmentSummary> => ({
      label: packageLabel(key),
      value: (each) => versionOf(each, key),
      highlight: (each) => changed.get(each)?.has(key) ?? false,
      group: "Primary packages",
    })),
  ];
}

/** How a package changed from one environment to the other; `same` where it did not. */
type Change = "upgraded" | "downgraded" | "added" | "removed" | "changed" | "same";

/** The kinds of change, in the order the comparison counts them. */
export const CHANGES: Exclude<Change, "same">[] = ["upgraded", "downgraded", "added", "removed", "changed"];

export interface PackageDifference {
  name: string;
  /** Whether it is Python or a primary package, which the comparison lists first. */
  primary: boolean;
  /** Its versions in each environment's files, or null where none of them has it. */
  from: string | null;
  to: string | null;
  change: Change;
}

/** Every package each environment file of a software environment lists, with the versions they give it. */
function packageVersions(db: Database, environment: EnvironmentSummary): Map<string, Set<string>> {
  const versions = new Map<string, Set<string>>();
  for (const id of environment.files) {
    for (const [name, text] of Object.entries(db.environments.get(id)?.packages ?? {})) {
      let set = versions.get(name);
      if (!set) versions.set(name, (set = new Set()));
      // `version (build)` as conda lists it; the build says nothing about the version.
      set.add(text.replace(/ \(.*\)$/, ""));
    }
  }
  return versions;
}

const newest = (versions: Set<string>): string => [...versions].sort(compareVersions).at(-1) ?? "";

/** Up or down by the newest version each side's files give it; `changed` where those agree but the rest do not. */
export function changeOf(before: Set<string> | undefined, after: Set<string> | undefined): Change {
  if (!before) return "added";
  if (!after) return "removed";
  const order = compareVersions(newest(after), newest(before));
  if (order > 0) return "upgraded";
  if (order < 0) return "downgraded";
  return [...before].sort().join() === [...after].sort().join() ? "same" : "changed";
}

/** The packages of two software environments, Python and the primary ones first in the table's order: only
 * those whose versions differ, or every one. */
export function packageDifferences(
  db: Database,
  from: EnvironmentSummary,
  to: EnvironmentSummary,
  { all = false } = {},
): PackageDifference[] {
  const before = packageVersions(db, from);
  const after = packageVersions(db, to);
  const text = (set: Set<string> | undefined): string | null => (set ? [...set].sort().join(", ") : null);
  return [...new Set([...before.keys(), ...after.keys()])]
    .map((name) => ({
      name,
      primary: VERSION_KEYS.includes(name),
      from: text(before.get(name)),
      to: text(after.get(name)),
      change: changeOf(before.get(name), after.get(name)),
    }))
    .filter((difference) => all || difference.change !== "same")
    .sort(
      (a, b) =>
        Number(b.primary) - Number(a.primary) ||
        (a.primary ? VERSION_KEYS.indexOf(a.name) - VERSION_KEYS.indexOf(b.name) : a.name.localeCompare(b.name)),
    );
}

/** How many packages changed in each way. */
export function changeCounts(rows: readonly PackageDifference[]): Record<Change, number> {
  const counts: Record<Change, number> = { upgraded: 0, downgraded: 0, added: 0, removed: 0, changed: 0, same: 0 };
  for (const row of rows) counts[row.change]++;
  return counts;
}

/** The line over the comparison: how many packages differ, and how many of them are primary. */
export function comparisonSummary(rows: readonly PackageDifference[]): string {
  const differing = rows.filter((row) => row.change !== "same");
  const primary = differing.filter((row) => row.primary).length;
  const packages = (count: number): string => `${count} package${count === 1 ? "" : "s"}`;
  const differ = differing.length === 1 ? "differs" : "differ";
  if (rows.length > differing.length)
    return `${packages(rows.length)}, of which ${differing.length} ${differ}, ${primary} of them primary`;
  return `${packages(differing.length)} ${differ}, ${primary} of them primary`;
}

/** The comparison as a download: one row per package, its versions in each environment and how it changed. */
export function differenceColumns(from: string, to: string): Column<PackageDifference>[] {
  return [
    { label: "Package", value: (row) => row.name },
    { label: "Primary", value: (row) => row.primary },
    { label: from, value: (row) => row.from },
    { label: to, value: (row) => row.to },
    { label: "Change", value: (row) => row.change },
  ];
}

/** What the comparison says in place of its table, or null where the table has something to show:
 * `comparable` counts the search's software environments whose files the results hold. */
export function comparisonNote(comparable: number, rows: number): string | null {
  if (comparable === 0) return "None of the search's software environments has an environment file to compare.";
  if (comparable === 1)
    return "Only one of the search's software environments has environment files: widen the search to compare two.";
  if (rows === 0) return "These two environments list the same packages at the same versions.";
  return null;
}

// ----------------------------------------------------------------------------------------------
// The URL: `?compare-from=<ID>&compare-to=<ID>` for the pair compared, and `?compare-hide-unchanged=false`
// where the packages that did not change are listed too.
// ----------------------------------------------------------------------------------------------

const FROM_PARAM = "compare-from";
const TO_PARAM = "compare-to";
const HIDE_UNCHANGED_PARAM = "compare-hide-unchanged";

export interface Comparison {
  /** The environments' IDs, or null where the address names none. */
  from: string | null;
  to: string | null;
  hideUnchanged: boolean;
}

export function comparisonFromSearch(search: string): Comparison {
  const params = new URLSearchParams(search);
  return {
    from: params.get(FROM_PARAM),
    to: params.get(TO_PARAM),
    hideUnchanged: params.get(HIDE_UNCHANGED_PARAM) !== "false",
  };
}

/** Writes the pair compared into a copy of `search`. It is written even where it is the latest two, which the page
 * compares where the address names none: newer results bring another two. */
export function pairSearch(from: string, to: string, search: string): string {
  return withParam(TO_PARAM, to, withParam(FROM_PARAM, from, search));
}

export function hideUnchangedSearch(hide: boolean, search: string): string {
  return withParam(HIDE_UNCHANGED_PARAM, hide ? null : "false", search);
}
