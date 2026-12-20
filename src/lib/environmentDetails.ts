// What the Software environments card shows: the environments a search selects side by side, with the
// versions of Python and every tracked package in each, and the packages that differ between any two.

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

/** One line of the side-by-side table: a fact about each environment, in the environments' order. */
export interface EnvironmentLine {
  label: string;
  values: (string | number | null)[];
  /** For a version: whether each environment's differs from the last one before it whose files say. */
  changed?: boolean[];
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

/** A version for each environment, marked where it differs from the last one before it whose files say. */
function versionLine(
  label: string,
  environments: readonly EnvironmentSummary[],
  versionOf: (environment: EnvironmentSummary) => string | null,
): EnvironmentLine {
  let previous: EnvironmentSummary | null = null;
  const changed = environments.map((each) => {
    // Without its files an environment's versions are unknown rather than absent: neither mark it nor compare with it.
    if (each.files.length === 0) return false;
    const differs = previous !== null && versionOf(each) !== versionOf(previous);
    previous = each;
    return differs;
  });
  return { label, values: environments.map(versionOf), changed };
}

function namedFor(environment: EnvironmentSummary): string {
  if (environment.dated) return "the paper's date";
  return environment.files.length ? "its first run" : "its ID (no file)";
}

/** The table of the environments side by side: when and where each ran, then its Python and tracked packages. */
export function environmentLines(environments: readonly EnvironmentSummary[]): EnvironmentLine[] {
  return [
    { label: "Named for", values: environments.map(namedFor) },
    { label: "Records", values: environments.map((each) => each.records) },
    { label: "Operating systems", values: environments.map((each) => each.systems.join(", ")) },
    { label: "Environment files", values: environments.map((each) => each.files.length) },
    versionLine("Python", environments, (each) => each.pythonVersion),
    ...PACKAGES_OF_INTEREST.map((name) =>
      versionLine(packageLabel(name), environments, (each) => each.packages[name] ?? null),
    ),
  ];
}

/** The side-by-side table's columns: the fact, then one per environment. */
export function environmentColumns(environments: readonly EnvironmentSummary[]): Column<EnvironmentLine>[] {
  return [
    { label: "", value: (line) => line.label },
    ...environments.map((each, index): Column<EnvironmentLine> => ({
      label: each.name,
      value: (line) => line.values[index],
      highlight: (line) => line.changed?.[index] ?? false,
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

const TRACKED = ["python", ...PACKAGES_OF_INTEREST];

/** The packages whose versions differ between two software environments, Python and the tracked ones first. */
export function packageDifferences(
  db: Database,
  from: EnvironmentSummary,
  to: EnvironmentSummary,
): PackageDifference[] {
  const before = packageVersions(db, from);
  const after = packageVersions(db, to);
  const text = (set: Set<string> | undefined): string | null => (set ? [...set].sort().join(", ") : null);
  return [...new Set([...before.keys(), ...after.keys()])]
    .map((name) => ({
      name,
      tracked: TRACKED.includes(name),
      from: text(before.get(name)),
      to: text(after.get(name)),
    }))
    .filter((difference) => difference.from !== difference.to)
    .sort(
      (a, b) =>
        Number(b.tracked) - Number(a.tracked) ||
        (a.tracked ? TRACKED.indexOf(a.name) - TRACKED.indexOf(b.name) : a.name.localeCompare(b.name)),
    );
}

export function differenceColumns(from: string, to: string): Column<PackageDifference>[] {
  return [
    { label: "Package", value: (row) => row.name },
    { label: "Tracked", value: (row) => row.tracked },
    { label: from, value: (row) => row.from },
    { label: to, value: (row) => row.to },
  ];
}

/** What the card says in place of its table, or null where the table has something to show: `shown` counts the
 * search's software environments, `comparable` those of them whose files the results hold. */
export function environmentsNote(
  count: { shown: number; comparable: number },
  comparing: boolean,
  sameChoice: boolean,
  differences: number,
): string | null {
  if (count.shown === 0) return "No records match the search.";
  if (!comparing) return null;
  if (count.comparable < 2) {
    return "The search selects fewer than two software environments whose files the results hold: widen it to compare two.";
  }
  if (sameChoice) return "Choose two different environments to compare.";
  return differences === 0 ? "These two environments list the same packages at the same versions." : null;
}
