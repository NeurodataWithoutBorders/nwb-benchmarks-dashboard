// The page's Backend / PyNWB switch: which family of results the figures show. Backend is the
// libraries that open a file (h5py and zarr-python); PyNWB reads the NWB file through them, and
// every slicing, version and incremental figure is PyNWB.

import { withParam } from "./url";

/** Every family, in the order the figures show them. */
export const FAMILIES = ["backend", "pynwb"] as const;

export type Family = (typeof FAMILIES)[number];

/** The switch's choices: every family together, or one. */
export const FAMILY_VIEWS = ["all", ...FAMILIES] as const;

export type FamilyView = (typeof FAMILY_VIEWS)[number];

/** `?family=backend` or `?family=pynwb`; absent means all. */
const FAMILY_PARAM = "family";

export function isFamilyView(value: string | null): value is FamilyView {
  return FAMILY_VIEWS.some((view) => view === value);
}

export function familyFromSearch(search: string): FamilyView {
  const value = new URLSearchParams(search).get(FAMILY_PARAM);
  return isFamilyView(value) ? value : "all";
}

/** Writes the view into a copy of `search`, keeping every param it does not own. */
export function familySearch(view: FamilyView, search: string): string {
  return withParam(FAMILY_PARAM, view === "all" ? null : view, search);
}

export function showsFamily(view: FamilyView, family: Family): boolean {
  return view === "all" || view === family;
}
