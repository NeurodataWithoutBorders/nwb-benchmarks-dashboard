import { describe, expect, it } from "vitest";
import { isPage, pageFromSearch, pageSearch, pageTitle } from "../../src/lib/pages";

describe("pages", () => {
  it.each([
    ["", "benchmarks"],
    ["?view=environments", "environments"],
    ["?view=machines", "machines"],
    ["?q=machine%3Aa&view=environments", "environments"],
    ["?view=nonsense", "benchmarks"],
    ["?view=toString", "benchmarks"],
  ])("reads %s as %s", (search, page) => {
    expect(pageFromSearch(search)).toBe(page);
  });

  it("writes the page, keeping the search and dropping it for the benchmarks", () => {
    expect(pageSearch("environments", "?test&mock_data")).toBe("?test&mock_data&view=environments");
    expect(pageSearch("environments", "?manuscript=true&q=a")).toBe("?manuscript=true&q=a&view=environments");
    expect(pageSearch("benchmarks", "?view=environments&q=a")).toBe("?q=a");
    expect(pageSearch("benchmarks", "?view=environments")).toBe("");
  });

  it("names each page in the tab's title", () => {
    expect(pageTitle("benchmarks")).toBe("NWB Benchmarks Dashboard");
    expect(pageTitle("machines")).toBe("Machines · NWB Benchmarks Dashboard");
    expect(pageTitle("environments")).toBe("Software environments · NWB Benchmarks Dashboard");
    expect(isPage(null)).toBe(false);
  });
});
