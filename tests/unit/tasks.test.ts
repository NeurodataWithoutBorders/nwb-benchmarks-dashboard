import { describe, expect, it } from "vitest";
import { FILE_OPENING_TITLES, slicingTitle } from "../../src/lib/figures/tasks";

describe("the tasks' names", () => {
  it("say which library opens a file, and whether a slice was preloaded", () => {
    expect(FILE_OPENING_TITLES).toEqual({ backend: "Remote File Opening", pynwb: "Remote File Opening - PyNWB" });
    expect([false, true].map(slicingTitle)).toEqual(["Remote Slicing - Not Preloaded", "Remote Slicing - Preloaded"]);
  });
});
