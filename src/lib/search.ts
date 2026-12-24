// The search's query language, after CodyCBakerPhD/website's record search: free text plus
// key:value filters such as machine:"LBNL Mac" or pynwb:3.1, with suggestions for both. A run has one
// value of each facet, so a key is given once, any of several values joined by commas, as in
// machine:a,b; different keys must all match. Nothing here touches the DOM.

import {
  EXCLUDED_SAMPLES,
  LBL_MAC_MACHINE_IDS,
  PACKAGES_OF_INTEREST,
  PAPER_EXCLUDE_NEWER,
  PAPER_EXCLUDE_OLDER,
  PAPER_REFERENCE_TIMEPOINT,
} from "./curation";
import type { Database } from "./database";
import {
  ALL_DATA,
  FACETS,
  FACET_BY_KEY,
  matchingRuns,
  normalize,
  type FacetDefinition,
  type FilterState,
} from "./filters";
import { compareVersions } from "./versions";

/** One term of a search, and where it sits in the search's text. */
interface Term {
  start: number;
  end: number;
  /** The filter's key, lowercased, or null for free text. */
  key: string | null;
  value: string;
  /** The value split at commas outside quotes, quotes taken away; the last is the one being typed. */
  pieces: string[];
}

/** A value's comma-separated alternatives, split outside quotes, with the quotes taken away. */
function splitPieces(raw: string): string[] {
  const pieces = [""];
  let quoted = false;
  for (const char of raw) {
    if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) pieces.push("");
    else pieces[pieces.length - 1] += char;
  }
  return pieces.map((piece) => piece.trim());
}

/** The values a term gives, any of which may match. */
function termValues(term: Term): string[] {
  return term.pieces.filter(Boolean);
}

/** Splits a search into terms at whitespace outside double quotes. Quotes keep a phrase or value together. */
export function parseTerms(query: string): Term[] {
  const terms: Term[] = [];
  let position = 0;
  while (position < query.length) {
    if (/\s/.test(query[position])) {
      position++;
      continue;
    }
    const start = position;
    let quoted = false;
    while (position < query.length && (quoted || !/\s/.test(query[position]))) {
      quoted = query[position] === '"' ? !quoted : quoted;
      position++;
    }
    const raw = query.slice(start, position);
    // A term opening with a quote is literal text, even if it holds a colon.
    const filter = /^([a-z][\w-]*):(.*)$/is.exec(raw);
    const value = filter ? filter[2] : raw;
    terms.push({
      start,
      end: position,
      key: filter ? filter[1].toLowerCase() : null,
      value: value.replace(/"/g, ""),
      pieces: splitPieces(value),
    });
  }
  return terms;
}

function formatValue(value: string): string {
  return /[\s",]/.test(value) ? `"${value.replace(/"/g, "")}"` : value;
}

/** A term as the search writes it, several values joined by commas, quoting any with a space, quote or comma. */
export function formatTerm(key: string, value: string | readonly string[]): string {
  return `${key}:${(typeof value === "string" ? [value] : value).map(formatValue).join(",")}`;
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/** The known key a mistyped one most likely meant, if any is close. */
export function closestKey(key: string, keys: readonly string[]): string | undefined {
  const ranked = keys
    .map((known) => ({ known, distance: editDistance(key, known) }))
    .sort((a, b) => a.distance - b.distance);
  return ranked.length > 0 && ranked[0].distance <= 2 ? ranked[0].known : undefined;
}

type FilterKind = "facet" | "date" | "exclusions";

interface SearchFilter {
  key: string;
  description: string;
  kind: FilterKind;
}

const DATE_KEY = "date";
const EXCLUSIONS_KEY = "exclusions";

/** Every key the search knows, in the order the suggestions list them. */
export const SEARCH_FILTERS: readonly SearchFilter[] = [
  ...FACETS.map((facet): SearchFilter => ({ key: facet.key, description: facet.label, kind: "facet" })),
  {
    key: DATE_KEY,
    description: "Date of the results, or a range such as date:2025-11..2026-03 or date:>=2025-11",
    kind: "date",
  },
  {
    key: EXCLUSIONS_KEY,
    description: `The ${EXCLUDED_SAMPLES.length} curated outlier samples: off to keep them`,
    kind: "exclusions",
  },
];

const FILTER_BY_KEY = new Map(SEARCH_FILTERS.map((filter) => [filter.key, filter]));

/** Keys the search takes but does not offer: date: is the way to pick results by when they were run,
 * and a suite commit says no more than that to a reader. Its values are still suggested once typed. */
const UNLISTED: ReadonlySet<string> = new Set(["commit"]);

/** The key of a term that a search gives once, if it is one: a run has one value of each facet, and one
 * date: term holds a whole range, so a second term could only narrow what the first already says. */
function onceKey(term: Term): string | null {
  const filter = term.key === null ? undefined : FILTER_BY_KEY.get(term.key);
  return filter && term.value.trim() !== "" ? filter.key : null;
}

interface SearchValue {
  /** The facet value itself, such as a machine's ID. */
  id: string;
  /** What the reader types and sees, such as "LBNL Mac (87fee77)". */
  label: string;
  /** How many results files have it. */
  count: number;
  /** Other IDs it answers to, by their start, as a software environment answers to its environment files'. */
  aliases?: string[];
}

/** Each key's values in a database, most common first, so the search can match and suggest them. */
export type SearchIndex = Map<string, SearchValue[]>;

export function buildSearchIndex(db: Database): SearchIndex {
  const index: SearchIndex = new Map();
  for (const facet of FACETS) {
    const counts = new Map<string, number>();
    for (const run of db.runs) {
      const value = facet.valueOf(run, db);
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    index.set(
      facet.key,
      [...counts.entries()]
        .map(([id, count]) => {
          const aliases = facet.aliasesOf?.(id, db).filter((alias) => alias !== id);
          return { id, label: facet.labelOf(id, db), count, ...(aliases?.length ? { aliases } : {}) };
        })
        .sort((a, b) => b.count - a.count || facet.compare(a.id, b.id, db)),
    );
  }
  const months = new Map<string, number>();
  for (const run of db.runs) months.set(run.timestamp.slice(0, 7), (months.get(run.timestamp.slice(0, 7)) ?? 0) + 1);
  index.set(
    DATE_KEY,
    [...months.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([month, count]) => ({ id: month, label: month, count })),
  );
  index.set(EXCLUSIONS_KEY, [
    { id: "on", label: "on", count: EXCLUDED_SAMPLES.length },
    { id: "off", label: "off", count: 0 },
  ]);
  return index;
}

const COMPARISON = /^(>=|<=|>|<|=)\s*(.*)$/;
const IS_VERSION = /^\s*v?\d/;

/** The comparison a typed value opens with, and the version after it, which may be yet to type. */
function readComparison(typed: string): { operator: string; version: string } | null {
  const match = COMPARISON.exec(typed.trim());
  return match && { operator: match[1], version: match[2] };
}

function compares(operator: string, difference: number): boolean {
  if (operator === ">") return difference > 0;
  if (operator === ">=") return difference >= 0;
  if (operator === "<") return difference < 0;
  if (operator === "<=") return difference <= 0;
  return difference === 0;
}

/**
 * Whether a typed value picks a value of a facet: as valueMatches has it, or, for a facet of versions,
 * by a comparison such as >=3.1, which no value that is not a version (unknown, not installed) meets.
 */
function facetValueMatches(typed: string, value: SearchValue, versioned: boolean): boolean {
  const comparison = versioned ? readComparison(typed) : null;
  if (!comparison) return valueMatches(typed, value);
  return (
    IS_VERSION.test(comparison.version) &&
    IS_VERSION.test(value.id) &&
    compares(comparison.operator, compareVersions(value.id, comparison.version))
  );
}

/** Whether a typed value picks a facet value: by its label, or by the start of its ID or of an alias. */
export function valueMatches(typed: string, value: SearchValue): boolean {
  const wanted = normalize(typed);
  return (
    normalize(value.label).includes(wanted) ||
    [value.id, ...(value.aliases ?? [])].some((id) => normalize(id).startsWith(wanted))
  );
}

const ISO_DAY = 86_400_000;

function dayString(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

/** The first and last day a `YYYY`, `YYYY-MM` or `YYYY-MM-DD` covers. */
export function dateSpan(date: string): [string, string] {
  const parts = date.split("-").map(Number);
  if (parts.length === 3) return [date, date];
  if (parts.length === 2) {
    const [year, month] = parts;
    return [dayString(Date.UTC(year, month - 1, 1)), dayString(Date.UTC(year, month, 1) - ISO_DAY)];
  }
  return [`${date}-01-01`, `${date}-12-31`];
}

const DATE = String.raw`\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?`;
const ONE_DATE = new RegExp(String.raw`^(>=|<=|>|<|=)?(${DATE})$`);
/** A range from one date to another, both included, as GitHub's search writes it: 2025-11..2026-03. */
const DATE_SPAN = new RegExp(String.raw`^(${DATE})?\.\.(${DATE})?$`);

/** The from and to a date: value such as 2025-11, >=2025-11-01, <2026 or 2025-11-01..2026-11-10 stands for,
 * or null if it is not one. */
export function dateRange(value: string): { from: string | null; to: string | null } | null {
  const text = value.replace(/\s/g, "");
  const span = DATE_SPAN.exec(text);
  if (span) {
    const [, start, end] = span;
    if (!start && !end) return null;
    return { from: start ? dateSpan(start)[0] : null, to: end ? dateSpan(end)[1] : null };
  }
  const match = ONE_DATE.exec(text);
  if (!match) return null;
  const [, comparison = "=", date] = match;
  const [first, last] = dateSpan(date);
  switch (comparison) {
    case ">":
      return { from: dayString(Date.parse(last) + ISO_DAY), to: null };
    case ">=":
      return { from: first, to: null };
    case "<":
      return { from: null, to: dayString(Date.parse(first) - ISO_DAY) };
    case "<=":
      return { from: null, to: last };
    default:
      return { from: first, to: last };
  }
}

/** The search that selects what the manuscript's single-environment figures draw: the LBNL Mac under
 * each of its machine IDs, results between the paper's start and end dates, in its reference environment. */
export const MANUSCRIPT_QUERY = [
  formatTerm(
    "machine",
    LBL_MAC_MACHINE_IDS.map((id) => id.slice(0, 7)),
  ),
  `${DATE_KEY}:${PAPER_EXCLUDE_OLDER}..${PAPER_EXCLUDE_NEWER}`,
  formatTerm("environment", PAPER_REFERENCE_TIMEPOINT),
].join(" ");

interface CompiledQuery {
  state: FilterState;
  /** What could not be used as typed, for the search's status line. */
  problems: string[];
  /** Whether any term narrows the selection at all. */
  narrowed: boolean;
}

function narrowFacet(facet: FacetDefinition, values: string[], index: SearchIndex, problems: Set<string>): string[] {
  const options = index.get(facet.key) ?? [];
  const chosen = new Set<string>();
  for (const value of values) {
    const matches = options.filter((option) => facetValueMatches(value, option, facet.versioned === true));
    if (matches.length === 0) problems.add(`No ${facet.label.toLowerCase()} matches "${value}".`);
    for (const match of matches) chosen.add(match.id);
  }
  return [...chosen];
}

function narrowDates(state: FilterState, value: string, problems: Set<string>): void {
  const range = dateRange(value);
  if (!range) {
    problems.add("Write dates like date:2025-11, or date:2025-11-01..2026-11-10 or date:>=2025-11-01 for a range.");
    return;
  }
  state.from = range.from;
  state.to = range.to;
}

function setExclusions(state: FilterState, value: string, problems: Set<string>): void {
  const setting = normalize(value);
  if (setting === "on" || setting === "off") state.applyExclusions = setting === "on";
  else problems.add("Write exclusions:off to keep the curated outlier samples, or exclusions:on to leave them out.");
}

function unknownKey(key: string, value: string): string {
  const suggestion = closestKey(key, [...FILTER_BY_KEY.keys()]);
  return `There is no ${key}: filter${value ? ", so it was searched as text" : ""}.${suggestion ? ` Did you mean ${suggestion}:?` : ""}`;
}

/** The one date: value that bounds the results as both terms do, or an example of one where they do not meet. */
function bothDates(first: Term, term: Term): string {
  const one = dateRange(first.value);
  const two = dateRange(term.value);
  const from =
    [one?.from, two?.from]
      .filter((date) => date)
      .sort()
      .at(-1) ?? "";
  const to = [one?.to, two?.to].filter((date) => date).sort()[0] ?? "";
  if (!one || !two || (from && to && from > to)) return "2025-11..2026-03";
  return from && to ? `${from}..${to}` : from ? `>=${from}` : `<=${to}`;
}

function repeatNote(key: string, first: Term, term: Term, query: string): string {
  const kind = FILTER_BY_KEY.get(key)?.kind;
  let instead = "";
  if (kind === "facet") {
    const values = termValues(first);
    for (const value of termValues(term)) {
      if (!values.some((each) => normalize(each) === normalize(value))) values.push(value);
    }
    instead = `: give several in one term, as in ${formatTerm(key, values)}`;
  } else if (kind === "date") {
    instead = `: give a range in one term, as in ${key}:${bothDates(first, term)}`;
  }
  return `Ignored ${query.slice(term.start, term.end)}, as ${key}: is given once${instead}.`;
}

/** Adds one term to the state, or to the facet values it collects for narrowFacet. */
function applyTerm(term: Term, state: FilterState, facetValues: Map<string, string[]>, problems: Set<string>): void {
  const value = term.value.trim();
  const filter = term.key === null ? undefined : FILTER_BY_KEY.get(term.key);
  if (term.key !== null && !filter) problems.add(unknownKey(term.key, value));
  // A key typed with no value yet narrows nothing.
  if (!value) return;
  if (!filter) state.text.push(normalize(term.key === null ? value : `${term.key}:${value}`));
  else if (filter.kind === "date") narrowDates(state, value, problems);
  else if (filter.kind === "exclusions") setExclusions(state, value, problems);
  else facetValues.set(filter.key, termValues(term));
}

/** The filter state a search stands for. */
export function compileQuery(query: string, index: SearchIndex): CompiledQuery {
  const state: FilterState = { ...ALL_DATA, selected: {}, text: [] };
  const problems = new Set<string>();
  const facetValues = new Map<string, string[]>();
  const given = new Map<string, Term>();
  for (const term of parseTerms(query)) {
    const key = onceKey(term);
    if (key !== null) {
      const first = given.get(key);
      if (first) {
        problems.add(repeatNote(key, first, term, query));
        continue;
      }
      given.set(key, term);
    }
    applyTerm(term, state, facetValues, problems);
  }
  for (const [key, values] of facetValues) {
    state.selected[key] = narrowFacet(FACET_BY_KEY.get(key) as FacetDefinition, values, index, problems);
  }
  const narrowed =
    state.from !== null || state.to !== null || !state.applyExclusions || facetValues.size > 0 || state.text.length > 0;
  return { state, problems: [...problems], narrowed };
}

/** The search with the curated outliers included or left out, its other terms as they were. The term for it goes
 * first, where a last one still being typed cannot take it in. */
export function withOutliers(query: string, included: boolean): string {
  const others = parseTerms(query).filter((term) => term.key !== EXCLUSIONS_KEY);
  return [
    ...(included ? [formatTerm(EXCLUSIONS_KEY, "off")] : []),
    ...others.map((term) => query.slice(term.start, term.end)),
  ].join(" ");
}

// ----------------------------------------------------------------------------------------------
// Suggestions: the filters and values a term being typed could become.
// ----------------------------------------------------------------------------------------------

export interface Suggestion {
  /** The term that replaces the one being typed. */
  text: string;
  key: string;
  value: string;
  /** Description of a filter, or how many results files have a value. */
  hint: string;
  count?: number;
  /** Whether the term is complete, rather than a filter's key awaiting its value. */
  complete: boolean;
  /** Whether it is listed as a bare key in a row with its group's others, as the packages are. */
  compact?: boolean;
}

interface SuggestionGroup {
  label: string;
  suggestions: Suggestion[];
}

export const MAX_VALUE_SUGGESTIONS = 8;

/** The label of the row of package keys, each of which filters by that package's version. */
export const PACKAGE_VERSIONS = "Package versions";

/** The term the caret is in, or an empty one where a new term would start. */
export function termAtCaret(query: string, caret: number): Term {
  return (
    parseTerms(query).find((term) => term.start <= caret && caret <= term.end) ?? {
      start: caret,
      end: caret,
      key: null,
      value: "",
      pieces: [""],
    }
  );
}

/** The index of the runs another search lets through, with how many of them have each value. */
function scopedIndex(db: Database, query: string, index: SearchIndex): SearchIndex {
  const { state, narrowed } = compileQuery(query, index);
  if (!narrowed) return index;
  const scoped = buildSearchIndex({ ...db, runs: matchingRuns(db, state) });
  // Whether outliers are kept does not depend on which runs are selected.
  scoped.set(EXCLUSIONS_KEY, index.get(EXCLUSIONS_KEY) ?? []);
  return scoped;
}

/** The values a term could take: those matching what is typed after its last comma, but those it picks already. */
function valueSuggestions(filter: SearchFilter, typed: string, chosen: string[], index: SearchIndex): Suggestion[] {
  const versioned = FACET_BY_KEY.get(filter.key)?.versioned === true;
  const values = index.get(filter.key) ?? [];
  const comparison = versioned ? readComparison(typed) : null;
  if (comparison) {
    // Each version the comparison could name, with how many records it would then find.
    const { operator, version } = comparison;
    return values
      .filter((value) => IS_VERSION.test(value.id) && value.label.startsWith(version))
      .slice(0, MAX_VALUE_SUGGESTIONS)
      .map((value) => {
        const bound = `${operator}${value.label}`;
        const count = values
          .filter((each) => facetValueMatches(bound, each, true))
          .reduce((sum, each) => sum + each.count, 0);
        return {
          text: formatTerm(filter.key, [...chosen, bound]),
          key: filter.key,
          value: bound,
          hint: String(count),
          count,
          complete: true,
        };
      });
  }
  const isChosen = (value: SearchValue): boolean => chosen.some((each) => facetValueMatches(each, value, versioned));
  return values
    .filter((value) => (!typed || valueMatches(typed, value)) && !isChosen(value))
    .slice(0, MAX_VALUE_SUGGESTIONS)
    .map((value) => ({
      text: formatTerm(filter.key, [...chosen, value.label]),
      key: filter.key,
      value: value.label,
      hint: filter.kind === "exclusions" ? (value.id === "on" ? "left out" : "kept") : String(value.count),
      count: value.count,
      complete: true,
    }));
}

function filterSuggestion(filter: SearchFilter): Suggestion {
  return { text: `${filter.key}:`, key: filter.key, value: "", hint: filter.description, complete: false };
}

/** The suggestions for a term, but none of a key the rest of the search gives already (`given`). */
export function suggestionGroups(
  term: Term,
  index: SearchIndex,
  given: ReadonlySet<string> = new Set(),
): SuggestionGroup[] {
  if (term.key !== null) {
    const filter = FILTER_BY_KEY.get(term.key);
    if (filter && given.has(filter.key)) return [];
    if (filter) {
      const several = filter.kind === "facet";
      const typed = several ? (term.pieces.at(-1) ?? "") : term.value;
      const chosen = several ? term.pieces.slice(0, -1).filter(Boolean) : [];
      return [{ label: filter.description, suggestions: valueSuggestions(filter, typed, chosen, index) }];
    }
    const suggestion = closestKey(term.key, [...FILTER_BY_KEY.keys()]);
    return suggestion
      ? [{ label: "Did you mean", suggestions: [filterSuggestion(FILTER_BY_KEY.get(suggestion) as SearchFilter)] }]
      : [];
  }
  const typed = normalize(term.value);
  // One row holds every package's key: a line each would bury the other filters under eleven alike.
  const listed = SEARCH_FILTERS.filter((filter) => !UNLISTED.has(filter.key) && !given.has(filter.key));
  const named = listed.filter((filter) => filter.key.startsWith(typed));
  const isPackage = (filter: SearchFilter): boolean => PACKAGES_OF_INTEREST.includes(filter.key);
  const groups: SuggestionGroup[] = [
    { label: "Filters", suggestions: named.filter((filter) => !isPackage(filter)).map(filterSuggestion) },
    {
      label: PACKAGE_VERSIONS,
      suggestions: named.filter(isPackage).map((filter) => ({ ...filterSuggestion(filter), compact: true })),
    },
  ];
  if (typed.length >= 2) {
    const values = listed
      .filter((filter) => filter.kind === "facet")
      .flatMap((filter) => valueSuggestions(filter, typed, [], index))
      .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
      .slice(0, MAX_VALUE_SUGGESTIONS);
    groups.unshift({ label: "Matching values", suggestions: values });
  }
  return groups.filter((group) => group.suggestions.length > 0);
}

/**
 * The suggestions for the term at the caret, with how many records each value has among those the rest
 * of the search leaves (given the database), and none of a key the rest of the search gives already.
 */
export function suggest(query: string, caret: number, index: SearchIndex, db?: Database): SuggestionGroup[] {
  const term = termAtCaret(query, caret);
  const rest = parseTerms(query).filter((other) => other.start !== term.start);
  const given = new Set(rest.flatMap((other) => onceKey(other) ?? []));
  const restQuery = rest.map((other) => query.slice(other.start, other.end)).join(" ");
  return suggestionGroups(term, db ? scopedIndex(db, restQuery, index) : index, given);
}

/** The search with the term at the caret replaced by a suggestion, and where the caret goes. */
export function applySuggestion(
  query: string,
  caret: number,
  suggestion: Suggestion,
): { query: string; caret: number } {
  const term = termAtCaret(query, caret);
  const before = query.slice(0, term.start);
  const after = query.slice(term.end);
  const inserted = suggestion.complete ? `${suggestion.text} ` : suggestion.text;
  return {
    query: before + inserted + (suggestion.complete ? after.trimStart() : after),
    caret: before.length + inserted.length,
  };
}
