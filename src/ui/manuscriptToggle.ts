// The header's manuscript button: what it says about itself, and its answer to a click before the dashboard is up.

import { withoutSettings } from "../lib/figureParams";
import { isManuscriptSearch, querySearch } from "../lib/filters";
import type { ManuscriptToggleElements } from "./elements";

/** Shows whether the search is the manuscript's, with the tooltip that says what the button does. */
export function describeManuscriptToggle(els: ManuscriptToggleElements, on: boolean): void {
  els.manuscriptToggle.setAttribute("aria-pressed", String(on));
  els.manuscriptToggle.setAttribute(
    "aria-label",
    on ? "Clear the manuscript's search for every record" : "Show the manuscript's figures",
  );
  els.manuscriptTooltipText.textContent = on
    ? "The search selects the records the manuscript draws its figures from, panels lettered."
    : "Search for the exact combination of records used in the official manuscript.";
}

/** The header is up well before the dashboard and its results, so until then a click goes into the address, which
 * the dashboard opens with. From there on the dashboard answers the button. */
export function initManuscriptToggle(els: ManuscriptToggleElements): void {
  describeManuscriptToggle(els, isManuscriptSearch(location.search));
  els.manuscriptToggle.addEventListener("click", () => {
    if (!els.dashboard.hidden) return;
    const on = !isManuscriptSearch(location.search);
    const kept = on ? withoutSettings(location.search) : location.search;
    history.replaceState(null, "", `${location.pathname}${querySearch("", kept, on)}${location.hash}`);
    describeManuscriptToggle(els, on);
  });
}
