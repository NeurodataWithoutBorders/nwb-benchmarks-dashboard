// The tasks the figures and their tables report on, named as the paper's heat maps title them.

import type { Family } from "../families";

export const FILE_OPENING_TITLES: Record<Family, string> = {
  backend: "Remote File Opening",
  pynwb: "Remote File Opening - PyNWB",
};

export function slicingTitle(preloaded: boolean): string {
  return `Remote Slicing - ${preloaded ? "Preloaded" : "Not Preloaded"}`;
}
