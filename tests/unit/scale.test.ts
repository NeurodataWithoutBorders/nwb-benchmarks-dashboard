import { describe, expect, it } from "vitest";
import { extent, niceTicks } from "../../src/lib/scale";

describe("niceTicks", () => {
  it("picks round steps", () => {
    expect(niceTicks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(niceTicks(0, 1, 4)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(niceTicks(3, 3)).toEqual([3]);
    expect(niceTicks(Number.NaN, 1)).toEqual([]);
  });
});

describe("extent", () => {
  it("pads the finite values", () => {
    expect(extent([0, 10])).toEqual([-0.5, 10.5]);
    expect(extent([2, 2])?.map((value) => Number(value.toFixed(2)))).toEqual([1.78, 2.22]);
    expect(extent([0, 0])).toEqual([-1.1, 1.1]);
    expect(extent([Number.NaN])).toBe(null);
  });

  it("keeps a log extent positive", () => {
    expect(extent([0, 10, 100], { log: true, pad: 0 })).toEqual([10, 100]);
    expect(extent([10, 10], { log: true })).toEqual([5, 20]);
  });
});
