import { describe, expect, it } from "vitest";
import { toTsv, type Column } from "../../src/lib/tsv";

describe("toTsv", () => {
  it("writes a header and one tab-separated line per row, quoting where needed", () => {
    const columns: Column<{ name: string; value: number | null }>[] = [
      { label: "Name", value: (row) => row.name },
      { label: "Value, s", value: (row) => row.value },
    ];
    expect(
      toTsv(columns, [
        { name: 'say "hi"', value: 1.5 },
        { name: "plain", value: null },
        { name: "line\nbreak", value: Number.NaN },
        { name: "a\ttab", value: 2 },
      ]),
    ).toBe('Name\tValue, s\n"say ""hi"""\t1.5\nplain\t\n"line\nbreak"\t\n"a\ttab"\t2\n');
  });
});
