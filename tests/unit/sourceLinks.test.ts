import { describe, expect, it } from "vitest";
import type { Run } from "../../src/lib/database";
import { RESULTS_REPOSITORY_URL, recordsSourceLink, resultsFileUrl, resultsFolderUrl } from "../../src/lib/sourceLinks";

const REPO = "https://github.com/NeurodataWithoutBorders/nwb-benchmarks-results";

function run(key: string, machineId: string): Run {
  return {
    key,
    timestamp: "",
    commitHash: "",
    environmentId: "e",
    environmentGroupId: "e",
    machineId,
    databaseVersion: "",
  };
}

const one = [run("results/a.json", "m1")];
const two = [run("results/a.json", "m1"), run("results/b.json", "m2")];

describe("source links", () => {
  it("points at the results repository's default branch", () => {
    expect(RESULTS_REPOSITORY_URL).toBe(REPO);
    expect(resultsFileUrl("results/a.json")).toBe(`${REPO}/blob/HEAD/results/a.json`);
    expect(resultsFolderUrl("machines")).toBe(`${REPO}/tree/HEAD/machines`);
  });

  it.each<[Run[], string, string]>([
    [one, `${REPO}/blob/HEAD/results/a.json`, "This record on GitHub"],
    [two, `${REPO}/tree/HEAD/results`, "All records on GitHub"],
    [[], `${REPO}/tree/HEAD/results`, "All records on GitHub"],
  ])("links the records to the one file or their folder", (runs, url, title) => {
    expect(recordsSourceLink(runs)).toEqual({ url, title });
  });
});
