import { describe, expect, it } from "vitest";
import { familyFromSearch, familySearch, isFamilyView, showsFamily } from "../../src/lib/families";

describe("families", () => {
  it.each([
    ["", "all"],
    ["?family=backend", "backend"],
    ["?family=pynwb&q=x", "pynwb"],
    ["?family=nonsense", "all"],
  ])("reads %s as %s", (search, view) => {
    expect(familyFromSearch(search)).toBe(view);
  });

  it("writes the view, keeping other params and dropping it for all", () => {
    expect(familySearch("pynwb", "?test&mock_data")).toBe("?test&mock_data&family=pynwb");
    expect(familySearch("all", "?family=pynwb&q=a")).toBe("?q=a");
    expect(familySearch("all", "?family=backend")).toBe("");
  });

  it("shows a family in its own view and in all", () => {
    expect(showsFamily("all", "backend")).toBe(true);
    expect(showsFamily("pynwb", "pynwb")).toBe(true);
    expect(showsFamily("pynwb", "backend")).toBe(false);
    expect(isFamilyView(null)).toBe(false);
  });
});
