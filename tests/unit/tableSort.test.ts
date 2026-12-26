import { describe, expect, it } from "vitest";
import { nextSort, sortRows, type TableSort } from "../../src/lib/tableSort";
import type { CellValue } from "../../src/lib/tsv";

describe("nextSort", () => {
  const ascending: TableSort = { column: 1, direction: "ascending" };
  const descending: TableSort = { column: 1, direction: "descending" };

  it.each([
    ["ascending from the table's own order", undefined, 1, ascending],
    ["descending next", ascending, 1, descending],
    ["back to the table's own order last", descending, 1, undefined],
    ["ascending on another column", descending, 2, { column: 2, direction: "ascending" }],
  ] as const)("goes %s", (_name, current, column, expected) => {
    expect(nextSort(current, column)).toEqual(expected);
  });
});

describe("sortRows", () => {
  const sorted = (values: CellValue[], direction: TableSort["direction"]): CellValue[] =>
    sortRows(values, (value) => value, direction);

  it.each<[string, CellValue[], CellValue[]]>([
    ["numbers by size, not digit by digit", [10, 9, -1, 1e-7, 100], [-1, 1e-7, 9, 10, 100]],
    [
      "an infinite number, as a fold change from zero, beyond the others",
      [Infinity, 3, Infinity],
      [3, Infinity, Infinity],
    ],
    ["text by letter, whatever its case", ["zarr", "HDF5", "dandi"], ["dandi", "HDF5", "zarr"]],
    ["versions part by part", ["3.13.5", "3.9.1", "3.11.7"], ["3.9.1", "3.11.7", "3.13.5"]],
    [
      "dates, and the environments that share one",
      ["2026-01-20 (2)", "2026-01-20", "2025-12-31"],
      ["2025-12-31", "2026-01-20", "2026-01-20 (2)"],
    ],
    ["no before yes", [true, false, true], [false, true, true]],
    ["numbers before text", ["unknown", 2, "1", 10], [2, 10, "1", "unknown"]],
  ])("orders %s", (_name, values, expected) => {
    expect(sorted(values, "ascending")).toEqual(expected);
    expect(sorted(values, "descending")).toEqual([...expected].reverse());
  });

  it.each(["ascending", "descending"] as const)("puts empty values last, %s", (direction) => {
    const filled = direction === "ascending" ? [1, 2] : [2, 1];
    expect(sorted([null, 2, Number.NaN, undefined, 1, ""], direction)).toEqual([
      ...filled,
      null,
      Number.NaN,
      undefined,
      "",
    ]);
  });

  it.each([
    ["ascending", ["b1", "d1", "a2", "c2", "e"]],
    ["descending", ["a2", "c2", "b1", "d1", "e"]],
  ] as const)("keeps ties in the order they came in, %s", (direction, expected) => {
    const rows = ["a2", "b1", "c2", "d1", "e"];
    expect(sortRows(rows, (row) => (row === "e" ? null : Number(row[1])), direction)).toEqual(expected);
    expect(rows).toEqual(["a2", "b1", "c2", "d1", "e"]);
  });
});
