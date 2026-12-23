import { describe, expect, it } from "vitest";
import { writeParams } from "../../src/lib/url";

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
