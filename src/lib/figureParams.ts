// The figure cards' part of the address: the view each card shows, as in `?traffic-view=table`, and the settings
// behind its gear, as in `?traffic-metric=amount_downloaded_in_bytes`. Each is absent while it is as it starts.

import type { FigureId } from "./filters";
import { writeParams } from "./url";

/** The param of every figure setting, led by its card's name. */
const SETTING_PARAMS = [
  "rankings-scale",
  "traffic-metric",
  "traffic-preload",
  "versions-benchmark",
  "versions-axis",
  "versions-environments",
  "incremental-scale",
  "incremental-environments",
] as const;

export type SettingParam = (typeof SETTING_PARAMS)[number];

/** Takes every figure setting out of a copy of `search`, so that each goes back where it starts. The views the
 * cards show stay. */
export function withoutSettings(search: string): string {
  const params = new URLSearchParams(search);
  for (const param of SETTING_PARAMS) params.delete(param);
  return writeParams(params);
}

/** The param that holds the view a card shows. */
export function viewParam(figure: FigureId): string {
  return `${figure}-view`;
}
