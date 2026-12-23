// What `nwb_benchmarks generate_figures` draws the manuscript's figures from, for the tests to hold the
// app's own search for them (MANUSCRIPT_QUERY) and the Python pipeline's numbers against.
import {
  ENVIRONMENT_TIMEPOINTS,
  LBL_MAC_MACHINE_IDS,
  PAPER_EXCLUDE_NEWER,
  PAPER_EXCLUDE_OLDER,
  PAPER_REFERENCE_TIMEPOINT,
} from "../../../src/lib/curation";
import type { FilterState } from "../../../src/lib/filters";

/** The pipeline's selection across some environments. It sets no end date; the manuscript's search does. */
export function paperState(environmentIds: string[], to: string | null = null): FilterState {
  return {
    from: PAPER_EXCLUDE_OLDER,
    to,
    applyExclusions: true,
    selected: { machine: LBL_MAC_MACHINE_IDS, environment: environmentIds },
    text: [],
  };
}

/** The selection of the figures that draw one environment, and of those that compare the dated ones. */
export const MANUSCRIPT_SELECTIONS = {
  reference: paperState([ENVIRONMENT_TIMEPOINTS[PAPER_REFERENCE_TIMEPOINT]], PAPER_EXCLUDE_NEWER),
  timepoints: paperState(Object.values(ENVIRONMENT_TIMEPOINTS), PAPER_EXCLUDE_NEWER),
};
