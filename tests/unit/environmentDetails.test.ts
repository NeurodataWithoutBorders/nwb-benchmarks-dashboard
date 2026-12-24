import { describe, expect, it } from "vitest";
import { ENVIRONMENT_TIMEPOINTS, PACKAGES_OF_INTEREST } from "../../src/lib/curation";
import { readDatabase, type Bundle } from "../../src/lib/database";
import {
  VERSION_KEYS,
  changeCounts,
  changeOf,
  changedVersions,
  comparisonFromSearch,
  comparisonNote,
  comparisonSummary,
  differenceColumns,
  environmentColumns,
  hideUnchangedSearch,
  packageDifferences,
  pairSearch,
  selectedEnvironments,
} from "../../src/lib/environmentDetails";
import { packageLabel } from "../../src/lib/environments";
import { ALL_DATA, applyFilters } from "../../src/lib/filters";

const DATED = ENVIRONMENT_TIMEPOINTS["2026-10-07"];

/** An environment file listing these packages, as conda does. */
function environmentFile(python: string, packages: Record<string, string>): Record<string, unknown> {
  return {
    [`${python} | test environment`]: Object.entries({ python, ...packages }).map(([name, version]) => ({
      name,
      version,
      build: "test_0",
      channel: "test",
    })),
  };
}

function run(day: string, environment: string, machine: string): Bundle {
  const timestamp = `2026-${day}-00-00-00`;
  return {
    [`results/timestamp-${timestamp}_environment-${environment}_machine-${machine}_results.json`]: {
      database_version: "4.0.0",
      timestamp,
      commit_hash: "0",
      environment_id: environment,
      machine_id: machine,
      results: {},
    },
  };
}

const OLD = { pynwb: "3.1.2", hdmf: "4.1.0", h5py: "3.14.0", numpy: "1.26.0", "only-old": "1.0" };
const NEW = { pynwb: "4.2.0", hdmf: "4.1.0", h5py: "3.16.0", numpy: "2.3.5", aiohttp: "3.14.5" };

const db = readDatabase({
  "machines/machine-mac.json": { name: "Mac", platform: { system: "Darwin" } },
  "machines/machine-linux.json": { name: "Linux", platform: { system: "Linux" } },
  "environments/environment-old.json": environmentFile("3.11.7", OLD),
  // The same package list under another ID, so one software environment with two files.
  "environments/environment-old-linux.json": environmentFile("3.11.7", OLD),
  "environments/environment-new.json": environmentFile("3.13.5", NEW),
  [`environments/environment-${DATED}.json`]: environmentFile("3.13.16", { ...NEW, pynwb: "4.3.0" }),
  ...run("01-03", "old-linux", "linux"),
  ...run("01-02", "old", "mac"),
  ...run("01-04", "missing-environment", "gone"),
  ...run("01-05", "new", "mac"),
  ...run("01-06", "new", "mac"),
  ...run("11-01", DATED, "mac"),
});
const environments = selectedEnvironments(applyFilters(db, ALL_DATA));
const [old, missing, recent, paper] = environments;

describe("selectedEnvironments", () => {
  it("lists the selected software environments in time order, counting their records and systems", () => {
    expect(
      environments.map(({ name, dated, date, records, systems, files }) => ({
        name,
        dated,
        date,
        records,
        systems,
        files,
      })),
    ).toEqual([
      {
        name: "2026-01-02",
        dated: false,
        date: "2026-01-02",
        records: 2,
        systems: ["Darwin", "Linux"],
        files: ["old", "old-linux"],
      },
      {
        name: "unknown environment (missing)",
        dated: false,
        date: "2026-01-04",
        records: 1,
        systems: ["unknown"],
        files: [],
      },
      { name: "2026-01-05", dated: false, date: "2026-01-05", records: 2, systems: ["Darwin"], files: ["new"] },
      { name: "2026-10-07", dated: true, date: "2026-10-07", records: 1, systems: ["Darwin"], files: [DATED] },
    ]);
    expect(old.pythonVersion).toBe("3.11.7");
    expect(paper.packages).toMatchObject({ pynwb: "4.3.0", hdmf: "4.1.0" });
    expect(missing.pythonVersion).toBeNull();
    expect(missing.packages).toEqual({});
  });

  it("is empty for a search that matches nothing", () => {
    expect(selectedEnvironments(applyFilters(db, { ...ALL_DATA, from: "2027-01-01" }))).toEqual([]);
  });
});

describe("environmentColumns", () => {
  const columns = environmentColumns(environments);
  const column = (label: string) => columns.find((each) => each.label === label);
  const cells = (label: string) => environments.map((each) => column(label)?.value(each));
  const marks = (label: string) => environments.map((each) => column(label)?.highlight?.(each) ?? null);

  it("has a column for the environment and its runs, then Python, then every primary package", () => {
    expect(columns.map((each) => each.label)).toEqual([
      "Environment",
      "Named for",
      "Records",
      "Operating systems",
      "Files",
      ...VERSION_KEYS.map((key) => (key === "python" ? "Python" : packageLabel(key))),
    ]);
    expect(columns.map((each) => each.group)).toEqual([
      ...Array.from({ length: 5 }, () => undefined),
      ...VERSION_KEYS.map(() => "Primary packages"),
    ]);
    expect(VERSION_KEYS.slice(0, 3)).toEqual(["python", "pynwb", "hdmf"]);
    expect([...VERSION_KEYS].sort()).toEqual(["python", ...PACKAGES_OF_INTEREST].sort());
    expect(cells("Environment")).toEqual(["2026-01-02", "unknown environment (missing)", "2026-01-05", "2026-10-07"]);
    expect(cells("Named for")).toEqual(["its first run", "its ID (no file)", "its first run", "the paper's date"]);
    expect(cells("Records")).toEqual([2, 1, 2, 1]);
    expect(cells("Operating systems")).toEqual(["Darwin, Linux", "unknown", "Darwin", "Darwin"]);
    expect(cells("Files")).toEqual([2, 0, 1, 1]);
    expect(marks("Records")).toEqual([null, null, null, null]);
  });

  it.each([
    ["Python", ["3.11.7", null, "3.13.5", "3.13.16"], [false, false, true, true]],
    ["PyNWB", ["3.1.2", null, "4.2.0", "4.3.0"], [false, false, true, true]],
    ["HDMF", ["4.1.0", null, "4.1.0", "4.1.0"], [false, false, false, false]],
    ["aiohttp", [null, null, "3.14.5", "3.14.5"], [false, false, true, false]],
  ])("marks where %s differs from the last environment above whose files say", (label, values, changed) => {
    expect(cells(label)).toEqual(values);
    expect(marks(label)).toEqual(changed);
  });

  it("marks only versions, and none in an environment without files", () => {
    expect(changedVersions(environments).get(recent)).toEqual(new Set(["python", "pynwb", "h5py", "aiohttp"]));
    expect(changedVersions(environments).has(missing)).toBe(false);
  });
});

describe("packageDifferences", () => {
  it("lists the packages whose versions differ, Python and the primary ones first, with how each changed", () => {
    expect(packageDifferences(db, old, recent)).toEqual([
      { name: "python", primary: true, from: "3.11.7", to: "3.13.5", change: "upgraded" },
      { name: "pynwb", primary: true, from: "3.1.2", to: "4.2.0", change: "upgraded" },
      { name: "h5py", primary: true, from: "3.14.0", to: "3.16.0", change: "upgraded" },
      { name: "aiohttp", primary: true, from: null, to: "3.14.5", change: "added" },
      { name: "numpy", primary: false, from: "1.26.0", to: "2.3.5", change: "upgraded" },
      { name: "only-old", primary: false, from: "1.0", to: null, change: "removed" },
    ]);
    expect(packageDifferences(db, recent, old).map((row) => row.change)).toEqual([
      "downgraded",
      "downgraded",
      "downgraded",
      "removed",
      "downgraded",
      "added",
    ]);
  });

  it("lists every package where asked, those that agree included", () => {
    const every = packageDifferences(db, old, recent, { all: true });
    expect(every.map((row) => row.name)).toEqual(["python", "pynwb", "hdmf", "h5py", "aiohttp", "numpy", "only-old"]);
    expect(every[2]).toEqual({ name: "hdmf", primary: true, from: "4.1.0", to: "4.1.0", change: "same" });
    expect(packageDifferences(db, old, old, { all: true })).toHaveLength(6);
  });

  it("finds no packages for an environment whose files the results do not hold", () => {
    expect(packageDifferences(db, missing, missing, { all: true })).toEqual([]);
  });

  it.each([
    [["1.0"], ["1.1"], "upgraded"],
    [["2.0"], ["1.10"], "downgraded"],
    [null, ["1.0"], "added"],
    [["1.0"], null, "removed"],
    [["1.0", "1.2"], ["1.2"], "changed"],
    [["1.2", "1.0"], ["1.0", "1.2"], "same"],
  ])("calls %j to %j %s, by the newest version of each", (before, after, change) => {
    expect(changeOf(before ? new Set(before) : undefined, after ? new Set(after) : undefined)).toBe(change);
  });

  it("counts each kind of change, and says how many packages differ", () => {
    const every = packageDifferences(db, old, recent, { all: true });
    expect(changeCounts(every)).toEqual({ upgraded: 4, downgraded: 0, added: 1, removed: 1, changed: 0, same: 1 });
    expect(comparisonSummary(every)).toBe("7 packages, of which 6 differ, 4 of them primary");
    expect(comparisonSummary(every.filter((row) => row.change !== "same"))).toBe(
      "6 packages differ, 4 of them primary",
    );
    expect(comparisonSummary(every.slice(0, 1))).toBe("1 package differs, 1 of them primary");
  });

  it("downloads one row per package, with its versions in each environment and how it changed", () => {
    const columns = differenceColumns("2026-01-02", "2026-01-05");
    expect(columns.map((column) => column.label)).toEqual(["Package", "Primary", "2026-01-02", "2026-01-05", "Change"]);
    const row = { name: "numpy", primary: false, from: "1", to: null, change: "removed" as const };
    expect(columns.map((column) => column.value(row))).toEqual(["numpy", false, "1", null, "removed"]);
  });
});

describe("comparisonNote", () => {
  it.each([
    [0, 0, "None of the search's software environments has an environment file to compare."],
    [1, 0, "Only one of the search's software environments has environment files: widen the search to compare two."],
    [3, 0, "These two environments list the same packages at the same versions."],
    [3, 4, null],
  ])("for %i environments with files and %i rows: %s", (comparable, rows, note) => {
    expect(comparisonNote(comparable, rows)).toBe(note);
  });
});

describe("the comparison in the address", () => {
  it.each([
    ["?view=environments", { from: null, to: null, hideUnchanged: true }],
    ["?compare-from=a&compare-to=b&compare-hide-unchanged=false", { from: "a", to: "b", hideUnchanged: false }],
    ["?compare-hide-unchanged=nonsense", { from: null, to: null, hideUnchanged: true }],
  ])("reads %s", (search, comparison) => {
    expect(comparisonFromSearch(search)).toEqual(comparison);
  });

  it("writes the pair, and whether unchanged packages are listed too, keeping the other params", () => {
    expect(pairSearch("a", "b", "?view=environments&compare-to=c")).toBe(
      "?view=environments&compare-to=b&compare-from=a",
    );
    expect(hideUnchangedSearch(false, "?q=x")).toBe("?q=x&compare-hide-unchanged=false");
    expect(hideUnchangedSearch(true, "?compare-hide-unchanged=false&q=x")).toBe("?q=x");
  });
});
