// The row between the search and the figures, from index.html's own markup, with its outliers' button in both
// states and its switch greyed out as the manuscript's search leaves it, in both themes; the page snapshots
// show the button off, in light.
import indexHtml from "../index.html?raw";
import { describeFamilyRadios } from "../src/ui/familySwitch";
import { describeOutliersToggle } from "../src/ui/outliersToggle";
import { withCard, withTheme } from "./utils";

function resultsRow(included: boolean): HTMLElement {
  const doc = new DOMParser().parseFromString(indexHtml, "text/html");
  const row = document.importNode(doc.getElementById("family-switch") as HTMLElement, true);
  describeOutliersToggle(row.querySelector("#outliers-toggle") as HTMLButtonElement, 7, included);
  row.style.margin = "0";
  return withCard(row);
}

function greyedOutRow(): HTMLElement {
  const row = resultsRow(false);
  describeFamilyRadios(row.querySelectorAll("input"), "all", true);
  return row;
}

function story(name: string, theme: "light" | "dark", included: boolean) {
  return { name, render: () => withTheme(theme, () => resultsRow(included)) };
}

export default {
  title: "Results",
};

export const LeftOut = story("Outliers left out", "light", false);
export const LeftOutDark = story("Outliers left out (dark)", "dark", false);
export const Included = story("Outliers included", "light", true);
export const IncludedDark = story("Outliers included (dark)", "dark", true);
export const GreyedOut = { name: "Switch greyed out", render: () => withTheme("light", greyedOutRow) };
export const GreyedOutDark = { name: "Switch greyed out (dark)", render: () => withTheme("dark", greyedOutRow) };
