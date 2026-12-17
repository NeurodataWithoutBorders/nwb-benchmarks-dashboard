// The page's Backend / PyNWB switch: which family of results the figures show. Backend is the
// libraries that open a file (h5py and zarr-python); PyNWB reads the NWB file through them, and
// every slicing, version and incremental figure is PyNWB.

export type Family = "backend" | "pynwb";
export type FamilyView = "all" | Family;

export const FAMILY_VIEWS: [FamilyView, string][] = [
  ["all", "All"],
  ["backend", "Backend"],
  ["pynwb", "PyNWB"],
];

/** `?family=backend` or `?family=pynwb`; absent means all. */
export const FAMILY_PARAM = "family";

export function isFamilyView(value: string | null): value is FamilyView {
  return FAMILY_VIEWS.some(([view]) => view === value);
}

export function familyFromSearch(search: string): FamilyView {
  const value = new URLSearchParams(search).get(FAMILY_PARAM);
  return isFamilyView(value) ? value : "all";
}

/** Writes the view into a copy of `search`, keeping every param it does not own. */
export function familySearch(view: FamilyView, search: string): string {
  const params = new URLSearchParams(search);
  if (view === "all") params.delete(FAMILY_PARAM);
  else params.set(FAMILY_PARAM, view);
  const text = params.toString().replace(/=(?=&|$)/g, "");
  return text ? `?${text}` : "";
}

export function showsFamily(view: FamilyView, family: Family): boolean {
  return view === "all" || view === family;
}
