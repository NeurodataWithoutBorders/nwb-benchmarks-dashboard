import { describe, expect, it } from "vitest";
import { EXCLUDED_SAMPLES, ENVIRONMENT_TIMEPOINTS, PACKAGES_OF_INTEREST } from "../../src/lib/curation";
import { readDatabase } from "../../src/lib/database";
import { applyFilters, matchingRuns } from "../../src/lib/filters";
import { synthesizeMockBundle } from "../../src/lib/mockBundle";
import {
  MAX_VALUE_SUGGESTIONS,
  PACKAGE_VERSIONS,
  SEARCH_FILTERS,
  applySuggestion,
  buildSearchIndex,
  closestKey,
  compileQuery,
  dateRange,
  dateSpan,
  formatTerm,
  parseTerms,
  suggest,
  suggestionGroups,
  termAtCaret,
  valueMatches,
  withOutliers,
} from "../../src/lib/search";
import { readParityBundle } from "./helpers/parity";

const db = readDatabase(readParityBundle());
const index = buildSearchIndex(db);

describe("terms", () => {
  it("splits a search at whitespace outside quotes, into filters and free text", () => {
    expect(parseTerms('  machine:"LBNL Mac"  hdf5 Date:>=2025 "a:b"')).toEqual([
      { start: 2, end: 20, key: "machine", value: "LBNL Mac", pieces: ["LBNL Mac"] },
      { start: 22, end: 26, key: null, value: "hdf5", pieces: ["hdf5"] },
      { start: 27, end: 38, key: "date", value: ">=2025", pieces: [">=2025"] },
      { start: 39, end: 44, key: null, value: "a:b", pieces: ["a:b"] },
    ]);
  });

  it.each([
    ["machine:a,b", ["a", "b"]],
    ['environment:"Python 3.11, PyNWB 3.1",2026', ["Python 3.11, PyNWB 3.1", "2026"]],
    ["machine:a,", ["a", ""]],
  ])("splits %s at its commas outside quotes", (query, pieces) => {
    expect(parseTerms(query)[0].pieces).toEqual(pieces);
  });

  it.each([
    ["machine", "LBNL Mac", 'machine:"LBNL Mac"'],
    ["pynwb", "3.1.3", "pynwb:3.1.3"],
    ["machine", 'say "hi"', 'machine:"say hi"'],
    ["environment", ["Python 3.11, PyNWB 3.1", "2026"], 'environment:"Python 3.11, PyNWB 3.1",2026'],
  ])("writes %s:%s as %s", (key, value, term) => {
    expect(formatTerm(key, value)).toBe(term);
  });

  it("names the key a mistyped one most likely meant", () => {
    expect(closestKey("pythn", ["machine", "python"])).toBe("python");
    expect(closestKey("zzzzzzzz", ["machine"])).toBeUndefined();
    expect(closestKey("x", [])).toBeUndefined();
  });

  it("finds the term at the caret, or an empty one between terms", () => {
    expect(termAtCaret("machine:a pyt", 12)).toMatchObject({ key: null, value: "pyt" });
    expect(termAtCaret("machine:a ", 10)).toEqual({ start: 10, end: 10, key: null, value: "", pieces: [""] });
  });
});

describe("dates", () => {
  it.each([
    ["2025", ["2025-01-01", "2025-12-31"]],
    ["2024-02", ["2024-02-01", "2024-02-29"]],
    ["2025-11-03", ["2025-11-03", "2025-11-03"]],
  ])("reads %s as the days it covers", (date, span) => {
    expect(dateSpan(date)).toEqual(span);
  });

  it.each([
    ["2025-11", { from: "2025-11-01", to: "2025-11-30" }],
    [">=2025-11", { from: "2025-11-01", to: null }],
    [">2025-11", { from: "2025-12-01", to: null }],
    ["<=2025", { from: null, to: "2025-12-31" }],
    ["< 2025", { from: null, to: "2024-12-31" }],
    ["=2025-01-02", { from: "2025-01-02", to: "2025-01-02" }],
    ["2025-11-01..2026-11-10", { from: "2025-11-01", to: "2026-11-10" }],
    ["2025-11..2026", { from: "2025-11-01", to: "2026-12-31" }],
    ["2025-11..", { from: "2025-11-01", to: null }],
    ["..2026-02", { from: null, to: "2026-02-28" }],
    ["..", null],
    ["2025..soon", null],
    ["2025-13", null],
    ["soon", null],
  ])("reads date:%s", (value, range) => {
    expect(dateRange(value)).toEqual(range);
  });
});

describe("the search index", () => {
  it("lists every facet's values with how many records have them, most common first", () => {
    const environments = index.get("environment") ?? [];
    expect(environments.map((value) => value.count).reduce((sum, count) => sum + count, 0)).toBe(db.runs.length);
    expect(environments[0].count).toBeGreaterThanOrEqual(environments[environments.length - 1].count);
    expect(environments.some((value) => value.label.startsWith("2026-10-07"))).toBe(true);
    expect(index.get("date")?.[0].id).toMatch(/^\d{4}-\d{2}$/);
    expect(index.get("exclusions")?.map((value) => value.id)).toEqual(["on", "off"]);
  });

  it("matches a value by its label or by the start of its ID", () => {
    const value = { id: "42bfe7119727f6ab", label: "2026-10-07 (42bfe71)", count: 1 };
    expect(valueMatches("2026-10", value)).toBe(true);
    expect(valueMatches("42BFE7", value)).toBe(true);
    expect(valueMatches("bfe7", value)).toBe(true);
    expect(valueMatches("9e22", value)).toBe(false);
  });
});

describe("compiling a search", () => {
  it("narrows nothing without terms", () => {
    const compiled = compileQuery("", index);
    expect(compiled.narrowed).toBe(false);
    expect(compiled.problems).toEqual([]);
    expect(applyFilters(db, compiled.state).runs).toHaveLength(db.runs.length);
  });

  it("allows any of a key's comma-separated values, and requires every key", () => {
    const one = compileQuery("environment:2026-10-07", index);
    expect(one.state.selected.environment).toEqual([ENVIRONMENT_TIMEPOINTS["2026-10-07"]]);
    const two = compileQuery("environment:2026-10-07,2025-09-01", index);
    expect(two.state.selected.environment).toHaveLength(2);
    const both = applyFilters(db, compileQuery("environment:2026-10-07 os:nowhere", index).state);
    expect(both.runs).toHaveLength(0);
  });

  it.each([
    [
      "environment:2026-10-07 environment:2025-09-01",
      "Ignored environment:2025-09-01, as environment: is given once: give several in one term, as in environment:2026-10-07,2025-09-01.",
    ],
    ["exclusions:off exclusions:on", "Ignored exclusions:on, as exclusions: is given once."],
    [
      "date:>=2025-11 date:<2026-11",
      "Ignored date:<2026-11, as date: is given once: give a range in one term, as in date:2025-11-01..2026-10-31.",
    ],
    [
      "date:>=2025-11 date:>=2026",
      "Ignored date:>=2026, as date: is given once: give a range in one term, as in date:>=2026-01-01.",
    ],
    [
      "date:<=2026 date:2027..",
      "Ignored date:2027.., as date: is given once: give a range in one term, as in date:2025-11..2026-03.",
    ],
  ])("ignores a second term of a key given once, in %s", (query, problem) => {
    const compiled = compileQuery(query, index);
    expect(compiled.problems).toEqual([problem]);
    expect(compiled.state).toEqual(compileQuery(query.split(" ")[0], index).state);
  });

  it.each([
    ["pynwb:>=3.1.3", ["3.1.3", "4.2.0"]],
    ["pynwb:>3.1.3", ["4.2.0"]],
    ["pynwb:<3.1.3", ["2.7.1.", "3.1.2"]],
    ["pynwb:<=3.1.2", ["2.7.1.", "3.1.2"]],
    ["pynwb:=3.1", []],
    ["pynwb:=3.1.3", ["3.1.3"]],
    ["pynwb:>=4,3.1.2", ["3.1.2", "4.2.0"]],
    ["pynwb:>=soon", []],
  ])("compares versions in %s", (query, versions) => {
    const all = (index.get("pynwb") ?? []).map((value) => value.id);
    const compiled = compileQuery(query, index);
    expect([...compiled.state.selected.pynwb].sort()).toEqual(versions.filter((version) => all.includes(version)));
    expect(compiled.problems.length).toBe(compiled.state.selected.pynwb.length === 0 ? 1 : 0);
  });

  it("leaves a comparison on a facet that has no versions as text to match", () => {
    expect(compileQuery("machine:>=3", index).problems).toEqual(['No machine matches ">=3".']);
  });

  it("reports values that match nothing, and keys it does not know", () => {
    expect(compileQuery("machine:nobody", index).problems).toEqual(['No machine matches "nobody".']);
    expect(compileQuery("pynwbb:2026", index).problems).toEqual([
      "There is no pynwbb: filter, so it was searched as text. Did you mean pynwb:?",
    ]);
    expect(compileQuery("bogus:", index).problems).toEqual(["There is no bogus: filter."]);
  });

  it("searches free text across every facet of a run", () => {
    const compiled = compileQuery("42BFE71", index);
    expect(compiled.state.text).toEqual(["42bfe71"]);
    const dataset = applyFilters(db, compiled.state);
    expect(dataset.runs.length).toBeGreaterThan(0);
    expect(new Set(dataset.runs.map((run) => run.environmentId))).toEqual(
      new Set([ENVIRONMENT_TIMEPOINTS["2026-10-07"]]),
    );
    expect(compileQuery("unknown:thing", index).state.text).toEqual(["unknown:thing"]);
  });

  it.each([
    ["date:2025-11..2026-03", "2025-11-01", "2026-03-31"],
    ["date:>=2025-12-15", "2025-12-15", null],
    ["date:<2026-11", null, "2026-10-31"],
  ])("takes the dates of one term, in %s", (query, from, to) => {
    expect(compileQuery(query, index).state).toMatchObject({ from, to });
  });

  it("says how to write a date it cannot read", () => {
    expect(compileQuery("date:soon", index).problems[0]).toContain("Write dates like");
  });

  it("keeps the curated outlier samples on request", () => {
    expect(compileQuery("exclusions:off", index).state.applyExclusions).toBe(false);
    expect(compileQuery("exclusions:on", index).state.applyExclusions).toBe(true);
    expect(compileQuery("exclusions:maybe", index).problems[0]).toContain("exclusions:off");
  });
});

describe("including the outliers in a search", () => {
  it.each([
    ["", true, "exclusions:off"],
    ['machine:"LBNL Mac"  hdf5', true, 'exclusions:off machine:"LBNL Mac" hdf5'],
    ["date:2025 Exclusions:on", true, "exclusions:off date:2025"],
    ['hdf5 python:"3.1', true, 'exclusions:off hdf5 python:"3.1'],
    ["exclusions:off date:2025", false, "date:2025"],
    ["exclusions:off", false, ""],
  ])("turns %j, included %s, into %j", (query, included, written) => {
    expect(withOutliers(query, included)).toBe(written);
    expect(compileQuery(written, index).state.applyExclusions).toBe(!included);
  });
});

describe("suggestions", () => {
  const term = (query: string) => termAtCaret(query, query.length);

  it("offers every filter on an empty search, and the ones a typed key starts", () => {
    const groups = suggestionGroups(term(""), index);
    expect(groups.map((group) => group.label)).toEqual(["Filters", PACKAGE_VERSIONS]);
    expect(groups[1].suggestions.map((suggestion) => suggestion.key)).toEqual(PACKAGES_OF_INTEREST);
    expect(groups[1].suggestions.every((suggestion) => suggestion.compact && !suggestion.complete)).toBe(true);
    expect(groups.flatMap((group) => group.suggestions.map((suggestion) => suggestion.key)).sort()).toEqual(
      SEARCH_FILTERS.map((filter) => filter.key)
        .filter((key) => key !== "commit")
        .sort(),
    );
    expect(suggestionGroups(term("com"), index)).toEqual([]);
    expect(suggestionGroups(term("commit:"), index)[0].suggestions.length).toBeGreaterThan(0);
    expect(suggestionGroups(term("h"), index).map((group) => group.label)).toEqual([PACKAGE_VERSIONS]);
    expect(suggestionGroups(term("pyt"), index).map((group) => group.label)).toEqual(["Filters"]);
    expect(suggestionGroups(term("2026"), index).map((group) => group.label)).toEqual(["Matching values"]);
  });

  it("offers a filter's values once its key is typed", () => {
    const [group] = suggestionGroups(term("environment:2026"), index);
    expect(group.label).toBe("Software environment");
    expect(group.suggestions[0].text).toBe("environment:2026-10-07");
    expect(group.suggestions[0].complete).toBe(true);
    const [exclusions] = suggestionGroups(term("exclusions:"), index);
    expect(exclusions.suggestions.map((suggestion) => suggestion.hint)).toEqual(["left out", "kept"]);
    expect(suggestionGroups(term("machine:"), index)[0].suggestions.length).toBeLessThanOrEqual(MAX_VALUE_SUGGESTIONS);
  });

  it("suggests the key a mistyped one meant, or nothing", () => {
    expect(suggestionGroups(term("pynwbb:x"), index)).toEqual([
      { label: "Did you mean", suggestions: [expect.objectContaining({ text: "pynwb:" })] },
    ]);
    expect(suggestionGroups(term("zzzzzzzz:x"), index)).toEqual([]);
  });

  it("replaces the term at the caret with the chosen suggestion", () => {
    const [group] = suggestionGroups(term("date:>=2025 environment:2026"), index);
    expect(applySuggestion("date:>=2025 environment:2026", 28, group.suggestions[0])).toEqual({
      query: "date:>=2025 environment:2026-10-07 ",
      caret: 35,
    });
    const filter = suggestionGroups(term("envi"), index)[1].suggestions[0];
    expect(applySuggestion("envi  pynwb:3", 4, filter)).toEqual({ query: "environment:  pynwb:3", caret: 12 });
  });
});

describe("suggestions given the rest of the search", () => {
  const offered = (query: string, caret = query.length) => suggest(query, caret, index, db);
  const i9 = 'cpu:"Intel(R) Core(TM) i9-14900K"';

  it("offers only the values that still find records alongside the other terms", () => {
    const [group] = offered(`${i9} environment:`);
    expect(group.suggestions.length).toBe(1);
    expect(offered("environment:")[0].suggestions.length).toBeGreaterThan(1);
    for (const suggestion of group.suggestions) {
      const { state } = compileQuery(`${i9} ${suggestion.text}`, index);
      expect(matchingRuns(db, state).length).toBe(suggestion.count);
    }
  });

  it("counts every record without the database", () => {
    expect(suggest(`${i9} environment:`, 41, index)[0].suggestions.length).toBeGreaterThan(1);
  });

  it.each([
    ["the values of a key the search gives already", "machine:ackermann machine:", []],
    ["the filters but those the search gives", "machine:ackermann ma", []],
    ["exclusions once", "exclusions:off exclusions:", []],
    ["dates once", "date:2025-11..2026-03 date:", []],
  ])("does not offer %s", (_, query, groups) => {
    expect(offered(query)).toEqual(groups);
  });

  it("leaves out the filters and values of keys the search gives", () => {
    const labels = offered("machine:ackermann m")
      .flatMap((group) => group.suggestions)
      .map((suggestion) => suggestion.key);
    expect(labels).not.toContain("machine");
  });

  it("offers more values after a comma, but those the term has already", () => {
    const [group] = offered("machine:ackermann,");
    const values = group.suggestions.map((suggestion) => suggestion.value);
    expect(values).not.toContain("ackermann (7143ac5)");
    expect(values.length).toBe((index.get("machine")?.length ?? 0) - 1);
    expect(group.suggestions[0].text).toBe(`machine:ackermann,${formatTerm("m", values[0]).slice(2)}`);
    const [narrowed] = offered("machine:ackermann,Light");
    expect(narrowed.suggestions.map((suggestion) => suggestion.text)).toEqual([
      'machine:ackermann,"LightAirship (87fee77)"',
    ]);
  });

  it("offers the versions a comparison could name, with the records each would find", () => {
    const [group] = offered("pynwb:>=");
    const versions = (index.get("pynwb") ?? []).filter((value) => /^\d/.test(value.id));
    expect(group.suggestions.map((suggestion) => suggestion.text).sort()).toEqual(
      versions.map((value) => `pynwb:>=${value.label}`).sort(),
    );
    for (const suggestion of group.suggestions) {
      expect(matchingRuns(db, compileQuery(suggestion.text, index).state).length).toBe(suggestion.count);
    }
    expect(offered("pynwb:>=4")[0].suggestions.every((suggestion) => suggestion.value.startsWith(">=4"))).toBe(true);
  });

  it("keeps offering both exclusions settings", () => {
    expect(offered(`${i9} exclusions:`)[0].suggestions.map((suggestion) => suggestion.value)).toEqual(["on", "off"]);
  });
});

it("counts the curated exclusions on the exclusions: filter", () => {
  const mock = buildSearchIndex(readDatabase(synthesizeMockBundle()));
  expect(mock.get("exclusions")?.[0].count).toBe(EXCLUDED_SAMPLES.length);
});
