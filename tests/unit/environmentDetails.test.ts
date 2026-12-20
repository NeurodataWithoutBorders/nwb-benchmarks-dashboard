import { describe, expect, it } from "vitest";
import { ENVIRONMENT_TIMEPOINTS, PACKAGES_OF_INTEREST } from "../../src/lib/curation";
import { readDatabase, type Bundle } from "../../src/lib/database";
import {
  differenceColumns,
  environmentColumns,
  environmentLines,
  environmentsNote,
  packageDifferences,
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
  // The same tracked versions with another numpy, so one software environment with two files.
  "environments/environment-old-linux.json": environmentFile("3.11.7", { ...OLD, numpy: "1.26.4" }),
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

describe("environmentLines", () => {
  const lines = environmentLines(environments);
  const line = (label: string) => lines.find((each) => each.label === label);

  it("has a line for the runs, then Python, then every tracked package", () => {
    expect(lines.map((each) => each.label)).toEqual([
      "Named for",
      "Records",
      "Operating systems",
      "Environment files",
      "Python",
      ...PACKAGES_OF_INTEREST.map(packageLabel),
    ]);
    expect(line("Named for")?.values).toEqual([
      "its first run",
      "its ID (no file)",
      "its first run",
      "the paper's date",
    ]);
    expect(line("Records")?.values).toEqual([2, 1, 2, 1]);
    expect(line("Operating systems")?.values).toEqual(["Darwin, Linux", "unknown", "Darwin", "Darwin"]);
    expect(line("Environment files")?.values).toEqual([2, 0, 1, 1]);
  });

  it.each([
    ["Python", ["3.11.7", null, "3.13.5", "3.13.16"], [false, false, true, true]],
    ["PyNWB", ["3.1.2", null, "4.2.0", "4.3.0"], [false, false, true, true]],
    ["HDMF", ["4.1.0", null, "4.1.0", "4.1.0"], [false, false, false, false]],
    ["aiohttp", [null, null, "3.14.5", "3.14.5"], [false, false, true, false]],
  ])("marks where %s differs from the last environment before whose files say", (label, values, changed) => {
    expect(line(label)?.values).toEqual(values);
    expect(line(label)?.changed).toEqual(changed);
  });

  it("marks nothing on the lines that are not versions", () => {
    expect(line("Records")?.changed).toBeUndefined();
  });
});

describe("environmentColumns", () => {
  const columns = environmentColumns([old, recent]);
  const pynwb = environmentLines([old, recent]).find((each) => each.label === "PyNWB");

  it("heads each column with an environment's name and highlights its changed versions", () => {
    expect(columns.map((column) => column.label)).toEqual(["", "2026-01-02", "2026-01-05"]);
    expect(pynwb && columns.map((column) => column.value(pynwb))).toEqual(["PyNWB", "3.1.2", "4.2.0"]);
    expect(pynwb && columns.map((column) => column.highlight?.(pynwb) ?? null)).toEqual([null, false, true]);
    expect(columns[1].highlight?.({ label: "Records", values: [2, 2] })).toBe(false);
  });
});

describe("packageDifferences", () => {
  it("lists the packages whose versions differ, Python and the tracked ones first", () => {
    expect(packageDifferences(db, old, recent)).toEqual([
      { name: "python", tracked: true, from: "3.11.7", to: "3.13.5" },
      { name: "h5py", tracked: true, from: "3.14.0", to: "3.16.0" },
      { name: "aiohttp", tracked: true, from: null, to: "3.14.5" },
      { name: "pynwb", tracked: true, from: "3.1.2", to: "4.2.0" },
      { name: "numpy", tracked: false, from: "1.26.0, 1.26.4", to: "2.3.5" },
      { name: "only-old", tracked: false, from: "1.0", to: null },
    ]);
  });

  it("finds no packages for an environment whose files the results do not hold", () => {
    expect(packageDifferences(db, missing, missing)).toEqual([]);
  });

  it("titles the comparison's columns by the two environments", () => {
    const columns = differenceColumns("2026-01-02", "2026-01-05");
    expect(columns.map((column) => column.label)).toEqual(["Package", "Tracked", "2026-01-02", "2026-01-05"]);
    const row = { name: "numpy", tracked: false, from: "1", to: null };
    expect(columns.map((column) => column.value(row))).toEqual(["numpy", false, "1", null]);
  });
});

describe("environmentsNote", () => {
  const SINGLE =
    "The search selects fewer than two software environments whose files the results hold: widen it to compare two.";
  it.each([
    [0, 0, false, false, 0, "No records match the search."],
    [0, 0, true, false, 0, "No records match the search."],
    [3, 3, false, false, 0, null],
    [1, 1, true, true, 0, SINGLE],
    [2, 1, true, true, 0, SINGLE],
    [3, 3, true, true, 0, "Choose two different environments to compare."],
    [3, 3, true, false, 0, "These two environments list the same packages at the same versions."],
    [3, 2, true, false, 4, null],
  ])("for %i environments, %i with files, comparing %s, the same choice %s and %i differences: %s", (...args) => {
    const [shown, comparable, comparing, sameChoice, differences, note] = args;
    expect(environmentsNote({ shown, comparable }, comparing, sameChoice, differences)).toBe(note);
  });
});
