// The dashboard's pages, as dandi-compute-page splits its own: the benchmarks' figures, and
// `?view=environments`, the software environments the search selects with their packages side by side.

export type Page = "benchmarks" | "environments";

export const PAGES: [Page, string][] = [
  ["benchmarks", "Benchmarks"],
  ["environments", "Software environments"],
];

/** `?view=environments`; absent means the benchmarks. */
export const PAGE_PARAM = "view";

export function isPage(value: string | null): value is Page {
  return PAGES.some(([page]) => page === value);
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
  const text = params.toString().replace(/=(?=&|$)/g, "");
  return text ? `?${text}` : "";
}

/** The browser tab's title on a page. */
export function pageTitle(page: Page): string {
  return page === "environments" ? "Software environments · NWB Benchmarks Dashboard" : "NWB Benchmarks Dashboard";
}
