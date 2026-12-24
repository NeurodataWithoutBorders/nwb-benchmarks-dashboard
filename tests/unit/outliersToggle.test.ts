// @vitest-environment jsdom
import { expect, it } from "vitest";
import { describeOutliersToggle } from "../../src/ui/outliersToggle";

it.each([
  [0, false, "Include 0 outliers", true],
  [1, false, "Include 1 outlier", false],
  [7, true, "Include 7 outliers", false],
])("describes %i outliers, included %s", (outliers, included, label, hidden) => {
  const toggle = document.createElement("button");
  describeOutliersToggle(toggle, outliers, included);
  expect(toggle.textContent).toBe(label);
  expect(toggle.hidden).toBe(hidden);
  expect(toggle.getAttribute("aria-pressed")).toBe(String(included));
});
