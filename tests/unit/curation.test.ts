import { describe, expect, it } from "vitest";
import {
  ENVIRONMENT_TIMEPOINTS,
  EXCLUDED_SAMPLES,
  TIMEPOINT_BY_ENVIRONMENT,
  outlierTest,
} from "../../src/lib/curation";

describe("curation", () => {
  it("maps environments to their timepoints both ways", () => {
    for (const [date, id] of Object.entries(ENVIRONMENT_TIMEPOINTS)) expect(TIMEPOINT_BY_ENVIRONMENT[id]).toBe(date);
  });

  it("recognizes exactly the listed samples", () => {
    const isOutlier = outlierTest(EXCLUDED_SAMPLES);
    const [sample] = EXCLUDED_SAMPLES;
    expect(isOutlier(sample)).toBe(true);
    expect(isOutlier({ ...sample, parameterCaseName: "OtherCase" })).toBe(false);
    expect(isOutlier({ ...sample, parameterCaseName: null })).toBe(false);
    expect(outlierTest([])(sample)).toBe(false);
  });
});
