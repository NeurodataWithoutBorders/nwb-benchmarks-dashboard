import { describe, expect, it } from "vitest";
import type { Run } from "../../src/lib/database";
import {
  RESULTS_REPOSITORY_URL,
  resultsFileUrl,
  resultsFolderUrl,
  totalSourceLink,
  type LinkedTotal,
} from "../../src/lib/sourceLinks";

const REPO = "https://github.com/NeurodataWithoutBorders/nwb-benchmarks-results";

function run(key: string, machineId: string): Run {
  return { key, timestamp: "", commitHash: "", environmentId: "e", machineId, databaseVersion: "" };
}

const one = [run("results/a.json", "m1")];
const two = [run("results/a.json", "m1"), run("results/b.json", "m2")];
const sameMachine = [run("results/a.json", "m1"), run("results/b.json", "m1")];

describe("source links", () => {
  it("points at the results repository's default branch", () => {
    expect(RESULTS_REPOSITORY_URL).toBe(REPO);
    expect(resultsFileUrl("results/a.json")).toBe(`${REPO}/blob/HEAD/results/a.json`);
    expect(resultsFolderUrl("machines")).toBe(`${REPO}/tree/HEAD/machines`);
  });

  it.each<[LinkedTotal, Run[], string, string]>([
    ["runs", one, `${REPO}/blob/HEAD/results/a.json`, "This record on GitHub"],
    ["runs", two, `${REPO}/tree/HEAD/results`, "All records on GitHub"],
    ["runs", [], `${REPO}/tree/HEAD/results`, "All records on GitHub"],
    ["machines", sameMachine, `${REPO}/blob/HEAD/machines/machine-m1.json`, "This machine on GitHub"],
    ["machines", two, `${REPO}/tree/HEAD/machines`, "All machines on GitHub"],
    ["machines", [run("results/a.json", "unknown")], `${REPO}/tree/HEAD/machines`, "All machines on GitHub"],
    ["environments", one, `${REPO}/tree/HEAD/environments`, "All environments on GitHub"],
  ])("links %s to the file or folder", (total, runs, url, title) => {
    expect(totalSourceLink(total, runs)).toEqual({ url, title });
  });
});
