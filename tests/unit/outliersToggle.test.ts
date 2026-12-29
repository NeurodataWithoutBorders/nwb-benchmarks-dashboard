// @vitest-environment jsdom
import { expect, it } from "vitest";
import { describeOutliersToggle } from "../../src/ui/outliersToggle";

it.each([
  [0, false, false, "Include 0 outliers", true],
  [1, false, true, "Include 1 outlier", false],
  [7, true, false, "Include 7 outliers", false],
])(
  "describes %i outliers, included %s, the manuscript's search %s",
  (outliers, included, manuscript, label, hidden) => {
    const toggle = document.createElement("button");
    describeOutliersToggle(toggle, outliers, included, manuscript);
    expect(toggle.textContent).toBe(label);
    expect(toggle.hidden).toBe(hidden);
    expect(toggle.getAttribute("aria-pressed")).toBe(String(included));
    expect(toggle.disabled).toBe(manuscript);
  },
);
