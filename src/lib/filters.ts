// Which runs the figures draw from. nwb-benchmarks' `generate_figures` fixes one selection (the
// LBNL Mac, results since 2025-11-01, one or all of the paper's environments); here every piece of
// run metadata is a facet the search (search.ts) can narrow, and the paper's selection is one such
// search.

import type { Modality } from "./benchmarkNames";
import {
  CURRENT_RESULTS_FORMAT,
  ENVIRONMENT_TIMEPOINTS,
  LBL_MAC_MACHINE_IDS,
  PACKAGES_OF_INTEREST,
  PAPER_EXCLUDE_NEWER,
  PAPER_EXCLUDE_OLDER,
  PAPER_REFERENCE_TIMEPOINT,
  isExcludedSample,
} from "./curation";
import { machineLabel, type Database, type Run, type Sample } from "./database";
import { environmentGroupLabel } from "./environments";
import { compareVersions, isAtLeast } from "./versions";

export interface FacetDefinition {
  /** The facet's search key, as in `machine:` or `pynwb:`. */
  key: string;
  label: string;
  valueOf: (run: Run, db: Database) => string;
  labelOf: (value: string, db: Database) => string;
  compare: (a: string, b: string, db: Database) => number;
  /** Whether its values are versions, which the search can then compare, as in `pynwb:>=3.1`. */
  versioned?: boolean;
  /** Other IDs a value also answers to, such as the environment files a software environment groups. */
  aliasesOf?: (value: string, db: Database) => string[];
}

const UNKNOWN = "unknown";
const byText = (a: string, b: string): number => a.localeCompare(b);
const byVersion = (a: string, b: string): number => {
  if (a === UNKNOWN || b === UNKNOWN) return a === b ? 0 : a === UNKNOWN ? 1 : -1;
  return compareVersions(a, b);
};
const asIs = (value: string): string => value;

function environmentSortKey(id: string, db: Database): string {
  const group = db.environmentGroups.get(id);
  // Paper environments first, by date; then the rest by their label.
  return group?.timepoint ? `0 ${group.timepoint}` : `1 ${environmentGroupLabel(group, id)}`;
}

export const FACETS: FacetDefinition[] = [
  {
    key: "machine",
    label: "Machine",
    valueOf: (run) => run.machineId,
    labelOf: (value, db) => machineLabel(db.machines.get(value), value),
    compare: (a, b, db) => machineLabel(db.machines.get(a), a).localeCompare(machineLabel(db.machines.get(b), b)),
  },
  {
    key: "os",
    label: "Operating system",
    valueOf: (run, db) => db.machines.get(run.machineId)?.system ?? UNKNOWN,
    labelOf: asIs,
    compare: byText,
  },
  {
    key: "cpu",
    label: "CPU",
    valueOf: (run, db) => db.machines.get(run.machineId)?.cpu ?? UNKNOWN,
    labelOf: asIs,
    compare: byText,
  },
  {
    key: "environment",
    label: "Software environment",
    valueOf: (run) => run.environmentGroupId,
    labelOf: (value, db) => environmentGroupLabel(db.environmentGroups.get(value), value),
    compare: (a, b, db) => environmentSortKey(a, db).localeCompare(environmentSortKey(b, db)),
    aliasesOf: (value, db) => db.environmentGroups.get(value)?.environmentIds ?? [],
  },
  {
    key: "python",
    label: "Python",
    valueOf: (run, db) => db.environments.get(run.environmentId)?.pythonVersion ?? UNKNOWN,
    labelOf: asIs,
    compare: byVersion,
    versioned: true,
  },
  ...PACKAGES_OF_INTEREST.map((name): FacetDefinition => ({
    key: name,
    label: `${name} version`,
    valueOf: (run, db) => {
      const environment = db.environments.get(run.environmentId);
      if (!environment) return UNKNOWN;
      return environment.packagesOfInterest[name] ?? "not installed";
    },
    labelOf: asIs,
    compare: byVersion,
    versioned: true,
  })),
  {
    key: "commit",
    label: "Benchmark suite commit",
    valueOf: (run) => run.commitHash,
    labelOf: (value) => value.slice(0, 7) || UNKNOWN,
    compare: byText,
  },
  {
    key: "format",
    label: "Results format version",
    valueOf: (run) => run.databaseVersion,
    labelOf: asIs,
    compare: byVersion,
    versioned: true,
  },
];

export const FACET_BY_KEY = new Map(FACETS.map((facet) => [facet.key, facet]));

export interface FilterState {
  /** Inclusive, `YYYY-MM-DD`, or null for no bound. */
  from: string | null;
  to: string | null;
  /** Drops the samples on the curated exclusion list (curation.ts). */
  applyExclusions: boolean;
  /** The values each facet is narrowed to; a facet that is absent allows every value. */
  selected: Record<string, string[]>;
  /** Free text, every piece of which has to appear in one of a run's facet values. */
  text: string[];
}

export const ALL_DATA: FilterState = { from: null, to: null, applyExclusions: true, selected: {}, text: [] };

/** The two selections `nwb_benchmarks generate_figures` draws the manuscript's figures from. */
export type ManuscriptSelection = "reference" | "timepoints";

function paperSelection(environmentIds: string[]): FilterState {
  return {
    from: PAPER_EXCLUDE_OLDER,
    to: PAPER_EXCLUDE_NEWER,
    applyExclusions: true,
    selected: { machine: [...LBL_MAC_MACHINE_IDS], environment: environmentIds },
    text: [],
  };
}

export const MANUSCRIPT_SELECTIONS: Record<ManuscriptSelection, FilterState> = {
  reference: paperSelection([ENVIRONMENT_TIMEPOINTS[PAPER_REFERENCE_TIMEPOINT]]),
  timepoints: paperSelection(Object.values(ENVIRONMENT_TIMEPOINTS)),
};

export type FigureId = "rankings" | "traffic" | "versions" | "incremental";

/** Which environments a figure that compares them draws from: the paper's dated ones, whichever
 * environment the search names, or the search's own. */
export type EnvironmentChoice = "dated" | "searched";

export function isEnvironmentChoice(value: string): value is EnvironmentChoice {
  return value === "dated" || value === "searched";
}

/** A selection with its environments replaced by the paper's dated ones. The manuscript's search names
 * its reference environment alone, and its comparisons across environments are this of it. */
export function withDatedEnvironments(state: FilterState): FilterState {
  return { ...state, selected: { ...state.selected, environment: Object.values(ENVIRONMENT_TIMEPOINTS) } };
}

function sameValues(a: readonly string[], b: readonly string[]): boolean {
  const sorted = [...b].sort();
  return a.length === b.length && [...a].sort().every((value, index) => value === sorted[index]);
}

/** Whether two filter states select the same runs and samples, however their values are ordered. */
export function sameSelection(a: FilterState, b: FilterState): boolean {
  const keys = Object.keys(a.selected);
  return (
    a.from === b.from &&
    a.to === b.to &&
    a.applyExclusions === b.applyExclusions &&
    sameValues(a.text, b.text) &&
    sameValues(keys, Object.keys(b.selected)) &&
    keys.every((key) => sameValues(a.selected[key], b.selected[key]))
  );
}

export const MANUSCRIPT_DESCRIPTION =
  `The manuscript's search: the LBNL Mac, results from ${PAPER_EXCLUDE_OLDER} to ${PAPER_EXCLUDE_NEWER}, in the ${PAPER_REFERENCE_TIMEPOINT} environment. ` +
  `The comparison across versions and the slice-by-slice figure draw the ${Object.keys(ENVIRONMENT_TIMEPOINTS).length} dated environments, ` +
  `as their figure settings choose.`;

/** Lowercases, strips accents and collapses whitespace, so text compares as a reader would. */
export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

const runTexts = new WeakMap<Run, string>();

/** Every facet value of a run, labels and raw values both, for free-text search. */
function runText(run: Run, db: Database): string {
  let text = runTexts.get(run);
  if (text === undefined) {
    text = normalize(
      FACETS.map((facet) => {
        const value = facet.valueOf(run, db);
        return [facet.labelOf(value, db), value, ...(facet.aliasesOf?.(value, db) ?? [])].join(" ");
      }).join(" "),
    );
    runTexts.set(run, text);
  }
  return text;
}

function runPasses(run: Run, db: Database, state: FilterState): boolean {
  if (state.from !== null && run.timestamp < `${state.from}-00-00-00`) return false;
  if (state.to !== null && run.timestamp > `${state.to}-23-59-59`) return false;
  for (const [key, values] of Object.entries(state.selected)) {
    const facet = FACET_BY_KEY.get(key);
    if (facet && !values.includes(facet.valueOf(run, db))) return false;
  }
  return state.text.every((text) => runText(run, db).includes(text));
}

/** The runs a filter state lets through, before any sample is looked at. */
export function matchingRuns(db: Database, state: FilterState): Run[] {
  return db.runs.filter((run) => runPasses(run, db, state));
}

export interface Row {
  sample: Sample;
  type: string;
  clean: string;
  modality: Modality | null;
  isPreloaded: boolean;
  /** The dense rank of the case's slice size within its modality, over the filtered data. */
  sliceNumber: number | null;
  variable: string;
  value: number;
  valueIndex: number;
}

/** The samples a filter state lets through, with the per-selection fields the figures need. */
export class Dataset {
  readonly runs: Run[];
  readonly samples: Sample[];
  readonly excluded: number;
  private readonly sliceNumbers = new Map<Sample, number | null>();
  private readonly rowsByType = new Map<string, Row[]>();

  constructor(
    readonly db: Database,
    readonly state: FilterState,
  ) {
    this.runs = matchingRuns(db, state);
    const kept = new Set(this.runs);
    let excluded = 0;
    this.samples = db.samples.filter((sample) => {
      if (!kept.has(sample.run)) return false;
      if (
        state.applyExclusions &&
        isExcludedSample(sample.run.machineId, sample.run.timestamp, sample.benchmarkName, sample.parameterCaseName)
      ) {
        excluded++;
        return false;
      }
      return true;
    });
    this.excluded = excluded;
    this.rankSliceSizes();
  }

  /** `scaling_value.rank("dense").over("modality")`, as `_preprocess_results` computes it, over the
   * current format's results; older results, which sliced other sizes, are ranked among themselves so
   * they do not renumber the current suite's slices. */
  private rankSliceSizes(): void {
    const group = (sample: Sample): string =>
      `${sample.modality} ${isAtLeast(sample.run.databaseVersion, CURRENT_RESULTS_FORMAT) ? "current" : "older"}`;
    const sizesByGroup = new Map<string, Set<number>>();
    for (const sample of this.samples) {
      if (sample.scalingValue === null) continue;
      let sizes = sizesByGroup.get(group(sample));
      if (!sizes) sizesByGroup.set(group(sample), (sizes = new Set()));
      sizes.add(sample.scalingValue);
    }
    const ranks = new Map<string, Map<number, number>>();
    for (const [key, sizes] of sizesByGroup) {
      ranks.set(key, new Map([...sizes].sort((a, b) => a - b).map((size, index) => [size, index + 1])));
    }
    for (const sample of this.samples) {
      const rank = sample.scalingValue === null ? null : (ranks.get(group(sample))?.get(sample.scalingValue) ?? null);
      this.sliceNumbers.set(sample, rank);
    }
  }

  sliceNumber(sample: Sample): number | null {
    return this.sliceNumbers.get(sample) ?? null;
  }

  /** Every value of every sample of one benchmark type (`BenchmarkDatabase.filter_tests`). */
  rows(type: string): Row[] {
    const cached = this.rowsByType.get(type);
    if (cached) return cached;
    const rows: Row[] = [];
    for (const sample of this.samples) {
      if (sample.type !== type) continue;
      const sliceNumber = this.sliceNumber(sample);
      for (const [variable, values] of sample.variables) {
        values.forEach((value, valueIndex) => {
          rows.push({
            sample,
            type,
            clean: sample.clean,
            modality: sample.modality,
            isPreloaded: sample.isPreloaded,
            sliceNumber,
            variable,
            value,
            valueIndex,
          });
        });
      }
    }
    this.rowsByType.set(type, rows);
    return rows;
  }

  /** The distinct software environments among the selected runs. */
  environmentGroupIds(): string[] {
    return [...new Set(this.runs.map((run) => run.environmentGroupId))];
  }
}

export function applyFilters(db: Database, state: FilterState): Dataset {
  return new Dataset(db, state);
}

// ----------------------------------------------------------------------------------------------
// The URL: `?q=<search>` for the search (search.ts). While the search is the manuscript's (MANUSCRIPT_QUERY
// in search.ts), `manuscript=true` leads the URL to say so; a URL with `manuscript` sets that search.
// ----------------------------------------------------------------------------------------------

export const QUERY_PARAM = "q";

/** `?manuscript=true`: the manuscript's search. A bare `?manuscript`, its older address, counts too. */
export const MANUSCRIPT_PARAM = "manuscript";

export function isManuscriptSearch(search: string): boolean {
  const params = new URLSearchParams(search);
  return params.has(MANUSCRIPT_PARAM) && params.get(MANUSCRIPT_PARAM) !== "false";
}

function writeParams(params: URLSearchParams): string {
  const text = params.toString().replace(/=(?=&|$)/g, "");
  return text ? `?${text}` : "";
}

/** Writes the search into a copy of `search`, keeping params it does not own (such as `test`), led by
 * `manuscript=true` where the search is the manuscript's. */
export function querySearch(query: string, search: string, manuscript = false): string {
  const params = new URLSearchParams(search);
  params.delete(MANUSCRIPT_PARAM);
  if (query.trim()) params.set(QUERY_PARAM, query.trim());
  else params.delete(QUERY_PARAM);
  return writeParams(new URLSearchParams([...(manuscript ? [[MANUSCRIPT_PARAM, "true"]] : []), ...params]));
}

/** The search the URL holds, or an empty one. */
export function queryFromSearch(search: string): string {
  return new URLSearchParams(search).get(QUERY_PARAM) ?? "";
}

export interface Totals {
  runs: number;
  machines: number;
  environments: number;
  benchmarks: number;
  cases: number;
  excluded: number;
}

/** What a selection holds, for the summary's totals. */
export function datasetTotals(dataset: Dataset): Totals {
  return {
    runs: dataset.runs.length,
    machines: new Set(dataset.runs.map((run) => run.machineId)).size,
    environments: dataset.environmentGroupIds().length,
    benchmarks: new Set(dataset.samples.map((sample) => sample.benchmarkName)).size,
    cases: dataset.samples.length,
    excluded: dataset.excluded,
  };
}
