// @vitest-environment jsdom
import { expect, it } from "vitest";
import { FAMILY_VIEWS, type FamilyView } from "../../src/lib/families";
import { describeFamilyRadios } from "../../src/ui/familySwitch";

it.each<[FamilyView, boolean, FamilyView]>([
  ["all", false, "all"],
  ["backend", false, "backend"],
  ["backend", true, "all"],
])("describes the switch at %s, the manuscript's search %s", (view, manuscript, checked) => {
  const radios = FAMILY_VIEWS.map((value) => {
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.value = value;
    return radio;
  });
  describeFamilyRadios(radios, view, manuscript);
  expect(radios.filter((radio) => radio.checked).map((radio) => radio.value)).toEqual([checked]);
  expect(radios.map((radio) => radio.disabled)).toEqual([manuscript, manuscript, manuscript]);
});
