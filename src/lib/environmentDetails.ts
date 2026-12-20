// What the Software environments page shows: the environments a search selects, one row each, with the
// versions of Python and every tracked package in each, and the packages of any two compared.

import type { Column } from "./csv";
import { PACKAGES_OF_INTEREST } from "./curation";
import type { Database } from "./database";
import { environmentGroupLabel, packageLabel } from "./environments";
import type { Dataset } from "./filters";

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
  /** The release of each tracked package it has. */
  packages: Record<string, string>;
}

/** A software environment as its first selected run finds it, before counting its runs. */
function summarize(db: Database, id: string, timestamp: string): EnvironmentSummary {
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
      byId.set(run.environmentGroupId, (summary = summarize(dataset.db, run.environmentGroupId, run.timestamp)));
    summary.records++;
    const system = dataset.db.machines.get(run.machineId)?.system ?? "unknown";
    if (!summary.systems.includes(system)) summary.systems = [...summary.systems, system].sort();
  }
  return [...byId.values()].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

/** Python, then the tracked packages, PyNWB and HDMF first as the paper names an environment by them. */
export const VERSION_KEYS = [
  "python",
  "pynwb",
  "hdmf",
  ...PACKAGES_OF_INTEREST.filter((name) => name !== "pynwb" && name !== "hdmf"),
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

/** One row per environment: its name, where and how often it ran, then its Python and each tracked package,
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
      label: key === "python" ? "Python" : packageLabel(key),
      value: (each) => versionOf(each, key),
      highlight: (each) => changed.get(each)?.has(key) ?? false,
    })),
  ];
}

export interface PackageDifference {
  name: string;
  /** Whether it is Python or a tracked package, which decide what counts as one software environment. */
  tracked: boolean;
  /** Its versions in each environment's files, or null where none of them has it. */
  from: string | null;
  to: string | null;
  differs: boolean;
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

/** The packages of two software environments, Python and the tracked ones first in the table's order: only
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
    .map((name) => {
      const versions = { from: text(before.get(name)), to: text(after.get(name)) };
      return { name, tracked: VERSION_KEYS.includes(name), ...versions, differs: versions.from !== versions.to };
    })
    .filter((difference) => all || difference.differs)
    .sort(
      (a, b) =>
        Number(b.tracked) - Number(a.tracked) ||
        (a.tracked ? VERSION_KEYS.indexOf(a.name) - VERSION_KEYS.indexOf(b.name) : a.name.localeCompare(b.name)),
    );
}

/** The comparison's columns, marking the versions that differ where it lists every package. */
export function differenceColumns(from: string, to: string, markDifferences = false): Column<PackageDifference>[] {
  const highlight = (row: PackageDifference): boolean => markDifferences && row.differs;
  return [
    { label: "Package", value: (row) => row.name },
    { label: "Tracked", value: (row) => row.tracked },
    { label: from, value: (row) => row.from, highlight },
    { label: to, value: (row) => row.to, highlight },
  ];
}

/** What the comparison says in place of its table, or null where the table has something to show:
 * `comparable` counts the search's software environments whose files the results hold. */
export function comparisonNote(
  comparable: number,
  sameChoice: boolean,
  onlyDiffering: boolean,
  rows: number,
): string | null {
  if (comparable === 0) return "None of the search's software environments has an environment file to compare.";
  if (onlyDiffering && sameChoice) return "Choose two different environments, or list every package of this one.";
  if (rows === 0) return "These two environments list the same packages at the same versions.";
  return null;
}
