// The row between the search and the figures, from index.html's own markup, with its outliers' button in both
// states: `?test&mock_data` holds no outliers, so no page snapshot shows the button.
import indexHtml from "../index.html?raw";
import { describeOutliersToggle } from "../src/ui/outliersToggle";
import { withCard, withTheme } from "./utils";

function resultsRow(included: boolean): HTMLElement {
  const doc = new DOMParser().parseFromString(indexHtml, "text/html");
  const row = document.importNode(doc.getElementById("family-switch") as HTMLElement, true);
  describeOutliersToggle(row.querySelector("#outliers-toggle") as HTMLButtonElement, 7, included);
  row.style.margin = "0";
  return withCard(row);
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
