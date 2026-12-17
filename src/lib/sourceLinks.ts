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

export type LinkedTotal = "runs" | "machines" | "environments";

export interface SourceLink {
  url: string;
  title: string;
}

/** Where a total's records live: the one file when the selection holds exactly one, else its folder.
 * Environment ids are curated after reading, so an environment links to its folder only. */
export function totalSourceLink(total: LinkedTotal, runs: readonly Run[]): SourceLink {
  if (total === "runs") {
    if (runs.length === 1) return { url: resultsFileUrl(runs[0].key), title: "This record on GitHub" };
    return { url: resultsFolderUrl("results"), title: "All records on GitHub" };
  }
  if (total === "machines") {
    const ids = new Set(runs.map((run) => run.machineId));
    if (ids.size === 1) {
      const [id] = ids;
      if (id !== "unknown")
        return { url: resultsFileUrl(`machines/machine-${id}.json`), title: "This machine on GitHub" };
    }
    return { url: resultsFolderUrl("machines"), title: "All machines on GitHub" };
  }
  return { url: resultsFolderUrl("environments"), title: "All environments on GitHub" };
}
