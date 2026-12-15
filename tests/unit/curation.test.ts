import { describe, expect, it } from "vitest";
import {
  EMPTY_CACHE_PRELOADED_READS,
  isEmptyCachePreloadedRead,
  ENVIRONMENT_TIMEPOINTS,
  EQUIVALENT_ENVIRONMENT_IDS,
  EXCLUDED_SAMPLES,
  TIMEPOINT_BY_ENVIRONMENT,
  canonicalEnvironmentId,
  isExcludedSample,
} from "../../src/lib/curation";

describe("curation", () => {
  const remfile = EMPTY_CACHE_PRELOADED_READS.find((name) => name.includes("Remfile") && name.startsWith("time")) ?? "";

  it.each([
    ["0.3.1 (pypi_0)", true],
    [undefined, true],
    ["0.4.9", true],
    ["0.5.0 (pypi_0)", false],
    ["0.10.0", false],
    ["1.0.0", false],
  ])("treats a cached preloaded read from nwb-benchmarks %s as empty-cache: %s", (version, empty) => {
    expect(isEmptyCachePreloadedRead(remfile, version)).toBe(empty);
  });

  it("names six reads, and leaves every other benchmark alone", () => {
    expect(EMPTY_CACHE_PRELOADED_READS).toHaveLength(6);
    expect(remfile).toBe(
      "time_remote_file_reading.HDF5PyNWBRemfilePreloadedWithCacheFileReadBenchmark.time_read_hdf5_pynwb_remfile_preloaded_with_cache",
    );
    expect(
      isEmptyCachePreloadedRead(
        "time_remote_file_reading.HDF5PyNWBRos3PreloadedFileReadBenchmark.time_read_hdf5_pynwb_ros3_preloaded_with_cache",
        "0.3.1",
      ),
    ).toBe(false);
  });

  it("maps environments to their timepoints both ways", () => {
    for (const [date, id] of Object.entries(ENVIRONMENT_TIMEPOINTS)) expect(TIMEPOINT_BY_ENVIRONMENT[id]).toBe(date);
  });

  it("files an equivalent environment under a dated one, and leaves any other as it is", () => {
    for (const [alias, canonical] of Object.entries(EQUIVALENT_ENVIRONMENT_IDS)) {
      expect(canonicalEnvironmentId(alias)).toBe(canonical);
      expect(TIMEPOINT_BY_ENVIRONMENT[canonical]).toBeDefined();
    }
    expect(canonicalEnvironmentId("unlisted")).toBe("unlisted");
  });

  it("recognizes exactly the listed samples", () => {
    const sample = EXCLUDED_SAMPLES[0];
    expect(isExcludedSample(sample.machineId, sample.timestamp, sample.benchmarkName, sample.parameterCaseName)).toBe(
      true,
    );
    expect(isExcludedSample(sample.machineId, sample.timestamp, sample.benchmarkName, "OtherCase")).toBe(false);
    expect(isExcludedSample(sample.machineId, sample.timestamp, sample.benchmarkName, null)).toBe(false);
  });
});
