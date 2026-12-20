// Which software environments count as one. An environment file is named by a hash of its contents, so the
// same packages turn up under several IDs: re-hashed when the file gained its `runtime` section, or built for
// another platform, with other transitive versions. Files whose package lists are identical are one
// environment; environments with the same Python and the same versions of every package the analysis tracks
// (PACKAGES_OF_INTEREST, the libraries the benchmarks call and those they call through) form a group, which
// the search and the comparison across versions show as one software environment. Each is named by a date,
// as the paper names its own: the paper's date where it holds a dated environment, else the day it first ran.

import { PACKAGES_OF_INTEREST, TIMEPOINT_BY_ENVIRONMENT } from "./curation";
import { numericVersion } from "./versions";

/** What an environment file says that decides which environments it counts as one with. */
export interface EnvironmentContents {
  id: string;
  /** The interpreter banner and the conda list, without the `runtime` section. */
  listing: string;
  pythonVersion: string | null;
  /** Every package with its version, as `version (build)` where conda listed a build. */
  packages: Record<string, string>;
}

export interface EnvironmentGroup {
  /** The paper's dated environment, where the group holds one, else its first environment ID in sort order. */
  id: string;
  /** Every environment file ID in the group, identical package lists included. */
  environmentIds: string[];
  pythonVersion: string | null;
  /** The numeric version of each defining package it has. */
  packages: Record<string, string>;
  /** The paper's date for the group, or null where it holds none of the dated environments. */
  timepoint: string | null;
  /** The day of its first run among all the results, or null where it never ran. */
  firstRun: string | null;
  /** Its Python, PyNWB and HDMF versions, and as few of the other primary packages as tell it from the others. */
  contents: string;
  /** Its short name: the paper's date, else its first run's (numbered where two first ran the same day). */
  label: string;
}

/** How a primary package is written in a label, where not as its name. */
const PACKAGE_LABELS: Record<string, string> = {
  pynwb: "PyNWB",
  hdmf: "HDMF",
  "hdmf-zarr": "HDMF-Zarr",
  lindi: "LINDI",
};

/** How a primary package is written for a reader: PyNWB for pynwb. */
export function packageLabel(name: string): string {
  return PACKAGE_LABELS[name] ?? name;
}

/** The packages every label names; the others are named only where they tell two groups apart. */
const HEADLINE_PACKAGES = ["pynwb", "hdmf"];

/** The one ID a set of equivalent IDs goes by: the paper's earliest dated one among them, else the first. */
function representative(ids: readonly string[]): string {
  const dated = ids.filter((id) => id in TIMEPOINT_BY_ENVIRONMENT);
  const pool = dated.length ? dated : ids;
  return [...pool].sort((a, b) =>
    (TIMEPOINT_BY_ENVIRONMENT[a] ?? a).localeCompare(TIMEPOINT_BY_ENVIRONMENT[b] ?? b),
  )[0];
}

function collect<T>(items: Iterable<T>, keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    let group = groups.get(key);
    if (!group) groups.set(key, (group = []));
    group.push(item);
  }
  return groups;
}

/** The ID each environment counts under: the representative of the environments whose package lists are
 * identical to its own, which `_preprocess_results` gives their results too. */
export function canonicalEnvironmentIds(environments: Iterable<EnvironmentContents>): Map<string, string> {
  const canonical = new Map<string, string>();
  for (const same of collect(environments, (environment) => environment.listing).values()) {
    const ids = same.map((environment) => environment.id);
    const chosen = representative(ids);
    for (const id of ids) canonical.set(id, chosen);
  }
  return canonical;
}

/** The release numbers of the defining packages an environment has (2.7.1 for 2.7.1.dev3+g9f92f234). */
export function definingVersions(environment: EnvironmentContents): Record<string, string> {
  const versions: Record<string, string> = {};
  for (const name of PACKAGES_OF_INTEREST) {
    const version = numericVersion(environment.packages[name])?.replace(/\.+$/, "");
    if (version) versions[name] = version;
  }
  return versions;
}

function groupKey(environment: EnvironmentContents): string {
  const versions = definingVersions(environment);
  return JSON.stringify([environment.pythonVersion, ...PACKAGES_OF_INTEREST.map((name) => versions[name])]);
}

function describe(group: Pick<EnvironmentGroup, "pythonVersion" | "packages">, names: readonly string[]): string {
  const parts = [`Python ${group.pythonVersion ?? "?"}`];
  for (const name of names) {
    if (name in group.packages) parts.push(`${packageLabel(name)} ${group.packages[name]}`);
  }
  return parts.join(" · ");
}

type Unlabelled = Omit<EnvironmentGroup, "label" | "contents">;

/** The packages that set a group apart from the others its headline names alike: PyNWB and HDMF, then each
 * time the package it has whose version differs from the most of those still alike, until none is. Only
 * packages it has, as a label names no package it lacks. */
function distinguishing(group: Unlabelled, alike: readonly Unlabelled[]): string[] {
  const extra: string[] = [];
  let others = alike.filter((other) => other !== group);
  const differing = (name: string): number =>
    others.filter((other) => other.packages[name] !== group.packages[name]).length;
  while (others.length > 0) {
    const best = PACKAGES_OF_INTEREST.filter(
      (name) => name in group.packages && !HEADLINE_PACKAGES.includes(name) && !extra.includes(name),
    )
      .sort((a, b) => differing(b) - differing(a))
      .at(0);
    if (best === undefined || differing(best) === 0) break;
    extra.push(best);
    others = others.filter((other) => other.packages[best] === group.packages[best]);
  }
  return [...HEADLINE_PACKAGES, ...PACKAGES_OF_INTEREST.filter((name) => extra.includes(name))];
}

/** Describes each group by Python, PyNWB and HDMF, and, where that would describe another alike, the fewest
 * other primary packages that tell it apart; then names it by the paper's date or its first run's. */
function labelGroups(groups: Unlabelled[]): EnvironmentGroup[] {
  const alike = collect(groups, (group) => describe(group, HEADLINE_PACKAGES));
  const described = groups.map((group) => {
    const headline = describe(group, HEADLINE_PACKAGES);
    return { ...group, contents: describe(group, distinguishing(group, alike.get(headline) ?? [group])) };
  });
  const sameDay = collect(described, (group) => group.timepoint ?? group.firstRun ?? group.contents);
  return described.map((group) => {
    const name = group.timepoint ?? group.firstRun ?? group.contents;
    const named = sameDay.get(name) ?? [group];
    // The paper's own goes first among a day's, then the others by when they first ran and their ID.
    const order = [...named].sort(
      (a, b) =>
        Number(b.timepoint !== null) - Number(a.timepoint !== null) ||
        (a.firstRun ?? "").localeCompare(b.firstRun ?? "") ||
        a.id.localeCompare(b.id),
    );
    const position = order.indexOf(group);
    return { ...group, label: position > 0 ? `${name} (${position + 1})` : name };
  });
}

/** The groups the environments fall into, by Python and the defining packages' versions, with the group each
 * environment ID (identical ones included, by `canonical`) belongs to. `firstRuns` gives the day each
 * environment ID first ran. */
export function groupEnvironments(
  environments: Iterable<EnvironmentContents>,
  canonical: ReadonlyMap<string, string>,
  firstRuns: ReadonlyMap<string, string> = new Map(),
): { groups: Map<string, EnvironmentGroup>; groupOf: Map<string, string> } {
  const unlabelled = [...collect(environments, groupKey).values()].map((members) => {
    const ids = [...canonical].filter(([, to]) => members.some((member) => member.id === to)).map(([id]) => id);
    const environmentIds = [...new Set([...ids, ...members.map((member) => member.id)])].sort();
    const id = representative(environmentIds);
    const runDays = environmentIds.flatMap((each) => firstRuns.get(each) ?? []).sort();
    return {
      id,
      environmentIds,
      pythonVersion: members[0].pythonVersion,
      packages: definingVersions(members[0]),
      timepoint: TIMEPOINT_BY_ENVIRONMENT[id] ?? null,
      firstRun: runDays.at(0) ?? null,
    };
  });
  const groups = new Map(labelGroups(unlabelled).map((group) => [group.id, group]));
  const groupOf = new Map<string, string>();
  for (const group of groups.values()) for (const id of group.environmentIds) groupOf.set(id, group.id);
  return { groups, groupOf };
}

/** A group's name, or what is known of an environment with no file to read. */
export function environmentGroupLabel(group: EnvironmentGroup | undefined, id: string): string {
  return group?.label ?? `unknown environment (${id.slice(0, 7)})`;
}
