// The switch beside the outliers' button that chooses which family of results the figures show.

import type { FamilyView } from "../lib/families";

/** Checks the view's radio. While the search is the manuscript's, which shows every panel, the switch is
 * greyed out at All instead. */
export function describeFamilyRadios(radios: Iterable<HTMLInputElement>, view: FamilyView, manuscript: boolean): void {
  const shown = manuscript ? "all" : view;
  for (const radio of radios) {
    radio.checked = radio.value === shown;
    radio.disabled = manuscript;
  }
}
