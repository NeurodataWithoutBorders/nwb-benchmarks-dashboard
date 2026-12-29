// The button at the end of the results' switch that includes the test cases left out as outliers.

/** Counts the outliers among the records the search selects, and shows as on while they are included. Hidden
 * where there are none, and greyed out while the search is the manuscript's, which leaves them out. */
export function describeOutliersToggle(
  toggle: HTMLButtonElement,
  outliers: number,
  included: boolean,
  manuscript: boolean,
): void {
  toggle.hidden = outliers === 0;
  toggle.textContent = `Include ${outliers} ${outliers === 1 ? "outlier" : "outliers"}`;
  toggle.setAttribute("aria-pressed", String(included));
  toggle.disabled = manuscript;
}
