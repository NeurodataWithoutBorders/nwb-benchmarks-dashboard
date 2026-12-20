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
    environment("linux-b", CURRENT, { platform: "linux-64", numpy: "2.5.3" }),
    environment("older-a", { ...CURRENT, pynwb: "3.1.2", hdmf: "4.1.0", h5py: "3.14.0" }, { python: "3.11.7" }),
    environment("older-b", { ...CURRENT, pynwb: "3.1.2", hdmf: "4.1.0", h5py: "3.15.1" }, { python: "3.11.7" }),
    environment("bare", {}, { python: "3.9.1" }),
    environment("newer-zarr", { ...CURRENT, zarr: "3.1.0 (pyh0)" }),
    environment("newer-aiohttp", { ...CURRENT, aiohttp: "3.14.5 (pypi_0)" }),
  ];
  const canonical = new Map([...environments.map((each): [string, string] => [each.id, each.id]), ["alias", DATED]]);
  const { groups, groupOf } = groupEnvironments(environments, canonical);

  it("groups environments by Python and the tracked packages, whatever their platform", () => {
    expect(groups.size).toBe(6);
    expect(groups.get(DATED)?.environmentIds).toEqual([DATED, "alias", "linux-a", "linux-b"].sort());
    expect(groupOf.get("linux-b")).toBe(DATED);
    expect(groupOf.get("alias")).toBe(DATED);
    expect(groupOf.get("older-b")).toBe("older-b");
    expect(groups.get(DATED)?.timepoint).toBe("2026-10-07");
    expect(definingVersions(environments[0])).toEqual({
      pynwb: "4.2.0",
      hdmf: "6.2.0",
      h5py: "3.16.0",
      zarr: "2.18.7",
    });
  });

  it("names each group by its versions, after the paper's date, and tells alike groups apart", () => {
    expect(groups.get(DATED)?.label).toBe("2026-10-07 · Python 3.13.16 · PyNWB 4.2.0 · HDMF 6.2.0");
    expect(groups.get("newer-zarr")?.label).toBe("Python 3.13.16 · PyNWB 4.2.0 · HDMF 6.2.0 · zarr 3.1.0");
    expect(groups.get("newer-aiohttp")?.label).toBe("Python 3.13.16 · PyNWB 4.2.0 · HDMF 6.2.0 · aiohttp 3.14.5");
    expect(groups.get("older-a")?.label).toBe("Python 3.11.7 · PyNWB 3.1.2 · HDMF 4.1.0 · h5py 3.14.0");
    expect(groups.get("older-b")?.label).toBe("Python 3.11.7 · PyNWB 3.1.2 · HDMF 4.1.0 · h5py 3.15.1");
    expect(groups.get("bare")?.label).toBe("Python 3.9.1");
    expect(environmentGroupLabel(groups.get("bare"), "bare")).toBe("Python 3.9.1");
    expect(environmentGroupLabel(undefined, "abcdefghij")).toBe("unknown environment (abcdefg)");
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
