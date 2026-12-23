// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { fillSelect } from "../../src/ui/select";

const optionsOf = (select: HTMLSelectElement): string[][] =>
  [...select.options].map((option) => [option.value, option.text]);

describe("fillSelect", () => {
  it("replaces the options it finds, and chooses one by its value", () => {
    const select = document.createElement("select");
    select.append(document.createElement("option"));
    fillSelect(
      select,
      [
        ["a", "First"],
        ["b", "Second"],
      ],
      "b",
    );
    expect(optionsOf(select)).toEqual([
      ["a", "First"],
      ["b", "Second"],
    ]);
    expect(select.value).toBe("b");
  });

  it("leaves nothing chosen where there are no options", () => {
    const select = document.createElement("select");
    fillSelect(select, [], "");
    expect(select.options).toHaveLength(0);
    expect(select.value).toBe("");
  });
});
