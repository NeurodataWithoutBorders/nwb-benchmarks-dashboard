import { describe, expect, it } from "vitest";
import { ENVIRONMENT_TIMEPOINTS } from "../../src/lib/curation";
import { readDatabase } from "../../src/lib/database";
import {
  canonicalEnvironmentIds,
  definingVersions,
  environmentGroupLabel,
  groupEnvironments,
  type EnvironmentContents,
} from "../../src/lib/environments";
import { ALL_DATA, applyFilters } from "../../src/lib/filters";
import { buildSearchIndex, compileQuery } from "../../src/lib/search";
import { readParityBundle } from "./helpers/parity";

const DATED = ENVIRONMENT_TIMEPOINTS["2026-10-07"];

/** An environment with these versions of the defining packages, built for one platform. */
function environment(
  id: string,
  versions: Record<string, string>,
  { python = "3.13.16", platform = "osx-arm64", numpy = "2.3.5" } = {},
): EnvironmentContents {
  const packages = { ...versions, numpy: `${numpy} (${platform})` };
  return { id, listing: JSON.stringify([python, packages]), pythonVersion: python, packages };
}

const CURRENT = { pynwb: "4.2.0 (pyh0)", hdmf: "6.2.0 (pyh0)", h5py: "3.16.0 (py313)", zarr: "2.18.7 (pyh0)" };

describe("canonicalEnvironmentIds", () => {
  it("files identical package lists under one ID: the dated one, else the first", () => {
    const canonical = canonicalEnvironmentIds([
      environment("e833ef39", CURRENT),
      environment(DATED, CURRENT),
      environment("bbb", CURRENT, { platform: "linux-64" }),
      environment("aaa", CURRENT, { platform: "linux-64" }),
      environment("ccc", CURRENT, { platform: "win-64" }),
    ]);
    expect(Object.fromEntries(canonical)).toEqual({
      e833ef39: DATED,
      [DATED]: DATED,
      aaa: "aaa",
      bbb: "aaa",
      ccc: "ccc",
    });
  });
});

describe("groupEnvironments", () => {
  const environments = [
    environment(DATED, CURRENT),
    environment("linux-a", CURRENT, { platform: "linux-64", numpy: "2.5.4" }),
    environment("linux-a-copy", CURRENT, { platform: "linux-64", numpy: "2.5.4" }),
    environment("linux-b", CURRENT, { platform: "linux-64", numpy: "2.5.3" }),
    environment("older-a", { ...CURRENT, pynwb: "3.1.2", hdmf: "4.1.0", h5py: "3.14.0" }, { python: "3.11.7" }),
    environment("older-b", { ...CURRENT, pynwb: "3.1.2", hdmf: "4.1.0", h5py: "3.15.1" }, { python: "3.11.7" }),
    environment("bare", {}, { python: "3.9.1" }),
    environment("newer-zarr", { ...CURRENT, zarr: "3.1.0 (pyh0)" }),
    environment("newer-aiohttp", { ...CURRENT, aiohttp: "3.14.5 (pypi_0)" }),
  ];
  const canonical = new Map([...environments.map((each): [string, string] => [each.id, each.id]), ["alias", DATED]]);
  const firstRuns = new Map([
    ["alias", "2026-10-07"],
    ["linux-a", "2026-10-09"],
    ["newer-zarr", "2026-10-12"],
    ["newer-aiohttp", "2026-10-12"],
    ["older-a", "2025-08-29"],
    ["bare", "2024-02-18"],
  ]);
  const { groups, groupOf } = groupEnvironments(environments, canonical, firstRuns);

  it("counts only identical package lists as one, keeping apart any that differ, even in one build", () => {
    expect(groups.size).toBe(8);
    expect(groups.get(DATED)?.environmentIds).toEqual([DATED, "alias"].sort());
    expect(groups.get("linux-a")?.environmentIds).toEqual(["linux-a", "linux-a-copy"]);
    expect(groupOf.get("alias")).toBe(DATED);
    expect(groupOf.get("linux-a-copy")).toBe("linux-a");
    expect(groupOf.get("linux-b")).toBe("linux-b");
    expect(groupOf.get("older-b")).toBe("older-b");
    expect(groups.get(DATED)?.timepoint).toBe("2026-10-07");
    expect(definingVersions(environments[0])).toEqual({
      pynwb: "4.2.0",
      hdmf: "6.2.0",
      h5py: "3.16.0",
      zarr: "2.18.7",
    });
  });

  it("names each group by the paper's date, else the day it first ran, numbering a day's second", () => {
    expect(groups.get(DATED)?.firstRun).toBe("2026-10-07");
    expect(
      ["bare", "older-a", "older-b", DATED, "newer-aiohttp", "newer-zarr"].map((id) =>
        environmentGroupLabel(groups.get(id), id),
      ),
    ).toEqual([
      "2024-02-18",
      "2025-08-29",
      "Python 3.11.7 · PyNWB 3.1.2 · HDMF 4.1.0 · h5py 3.15.1",
      "2026-10-07",
      "2026-10-12",
      "2026-10-12 (2)",
    ]);
    expect(environmentGroupLabel(undefined, "abcdefghij")).toBe("unknown environment (abcdefg)");
  });

  it("names environments that never ran by their versions, numbering those alike", () => {
    const unrun = ["b", "a"].map((id) => environment(id, CURRENT, { numpy: id }));
    const { groups } = groupEnvironments(unrun, canonicalEnvironmentIds(unrun), new Map());
    expect(groups.get("a")?.label).toBe("Python 3.13.16 · PyNWB 4.2.0 · HDMF 6.2.0");
    expect(groups.get("b")?.label).toBe("Python 3.13.16 · PyNWB 4.2.0 · HDMF 6.2.0 (2)");
  });

  it("describes each group by its versions, and as few others as tell it from those alike", () => {
    expect(
      ["bare", "older-a", "older-b", DATED, "newer-aiohttp", "newer-zarr"].map((id) => groups.get(id)?.contents),
    ).toEqual([
      "Python 3.9.1",
      "Python 3.11.7 · PyNWB 3.1.2 · HDMF 4.1.0 · h5py 3.14.0",
      "Python 3.11.7 · PyNWB 3.1.2 · HDMF 4.1.0 · h5py 3.15.1",
      "Python 3.13.16 · PyNWB 4.2.0 · HDMF 6.2.0 · zarr 2.18.7",
      "Python 3.13.16 · PyNWB 4.2.0 · HDMF 6.2.0 · aiohttp 3.14.5",
      "Python 3.13.16 · PyNWB 4.2.0 · HDMF 6.2.0 · zarr 3.1.0",
    ]);
  });
});

describe("the published environments", () => {
  const db = readDatabase(readParityBundle());

  it("count the re-hashed 2026-10-07 environment as the dated one, and find it by either ID", () => {
    const dated = applyFilters(db, { ...ALL_DATA, selected: { environment: [DATED] } });
    const rehashed = db.runs.filter((run) => run.key.includes("e833ef393e1bef9cf9915915b1604a87c7b004dc"));
    expect(rehashed.length).toBeGreaterThan(0);
    expect(rehashed.every((run) => dated.runs.includes(run))).toBe(true);
    const { state } = compileQuery("environment:e833ef3", buildSearchIndex(db));
    expect(state.selected.environment).toEqual([DATED]);
  });
});
