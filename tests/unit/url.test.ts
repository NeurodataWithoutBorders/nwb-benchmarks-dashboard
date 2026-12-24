import { describe, expect, it } from "vitest";
import { withParam, writeParams } from "../../src/lib/url";

describe("writeParams", () => {
  it.each([
    ["", ""],
    ["?q=a&view=machines", "?q=a&view=machines"],
    ["?test=&mock_data=&q=a", "?test&mock_data&q=a"],
    ["?q=a&test=", "?q=a&test"],
    ["?q=a=", "?q=a%3D"],
  ])("writes the params of %s as %s", (search, written) => {
    expect(writeParams(new URLSearchParams(search))).toBe(written);
  });
});

describe("withParam", () => {
  it.each([
    ["b", "?a=1", "?a=1&key=b"],
    ["b", "?key=a&test", "?key=b&test"],
    ["a b", "", "?key=a+b"],
    [null, "?test&key=a&q=x", "?test&q=x"],
    [null, "?key=a", ""],
  ])("writes %s into %s as %s", (value, search, written) => {
    expect(withParam("key", value, search)).toBe(written);
  });
});
