// The button at the end of the results' switch that includes the test cases left out as outliers.

/** Counts the outliers among the records the search selects, and shows as on while they are included. Hidden
 * where there are none. */
export function describeOutliersToggle(toggle: HTMLButtonElement, outliers: number, included: boolean): void {
  toggle.hidden = outliers === 0;
  toggle.textContent = `Include ${outliers} ${outliers === 1 ? "outlier" : "outliers"}`;
  toggle.setAttribute("aria-pressed", String(included));
}
