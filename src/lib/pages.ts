// The dashboard's pages, as dandi-compute-page splits its own: the benchmarks' figures, `?view=machines`,
// the machines the search selects with their hardware, and `?view=environments`, the software environments
// it selects with their packages side by side.

import { writeParams } from "./url";

/** Every page, in the order the header links to them. */
export const PAGES = ["benchmarks", "machines", "environments"] as const;

export type Page = (typeof PAGES)[number];

const PAGE_LABELS: Record<Page, string> = {
  benchmarks: "Benchmarks",
  machines: "Machines",
  environments: "Software environments",
};

/** `?view=machines` or `?view=environments`; absent means the benchmarks. */
export const PAGE_PARAM = "view";

export function isPage(value: string | null): value is Page {
  return value !== null && Object.hasOwn(PAGE_LABELS, value);
}

export function pageFromSearch(search: string): Page {
  const value = new URLSearchParams(search).get(PAGE_PARAM);
  return isPage(value) ? value : "benchmarks";
}

/** Writes the page into a copy of `search`, keeping every param it does not own, the search's included. */
export function pageSearch(page: Page, search: string): string {
  const params = new URLSearchParams(search);
  if (page === "benchmarks") params.delete(PAGE_PARAM);
  else params.set(PAGE_PARAM, page);
  return writeParams(params);
}

/** The browser tab's title on a page. */
export function pageTitle(page: Page): string {
  return page === "benchmarks" ? "NWB Benchmarks Dashboard" : `${PAGE_LABELS[page]} · NWB Benchmarks Dashboard`;
}
