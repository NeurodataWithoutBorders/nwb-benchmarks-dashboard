// Where the records behind a selection live on GitHub, as dandi/usage-page links its source data:
// the repository in general, and the folder or the one file a selection narrows to.

import { RESULTS_REPOSITORY } from "./bundle";
import type { Run } from "./database";

export const RESULTS_REPOSITORY_URL = `https://github.com/${RESULTS_REPOSITORY}`;

// HEAD follows the repository's default branch, which the published bundle is built from.
export function resultsFileUrl(path: string): string {
  return `${RESULTS_REPOSITORY_URL}/blob/HEAD/${path}`;
}

export function resultsFolderUrl(folder: string): string {
  return `${RESULTS_REPOSITORY_URL}/tree/HEAD/${folder}`;
}

/** The records every figure is drawn from, where the modebar's "View source data on GitHub" button goes. */
export const SOURCE_DATA_URL = resultsFolderUrl("results");

export interface SourceLink {
  url: string;
  title: string;
}

/** Where the selection's records live: the one file when it holds exactly one, else the folder of them all. */
export function recordsSourceLink(runs: readonly Run[]): SourceLink {
  if (runs.length === 1) return { url: resultsFileUrl(runs[0].key), title: "This record on GitHub" };
  return { url: SOURCE_DATA_URL, title: "All records on GitHub" };
}
