// A figure card's settings: the selects that hold them, each with a param of the address, and the popup they sit
// in, after dandi/usage-page's, which the gear button opens and closes and a click elsewhere or Escape closes again.

import type { SettingParam } from "../lib/figureParams";
import { withParam } from "../lib/url";
import { fillSelect } from "./select";

/** One figure setting, chosen from a select. */
export interface Setting<T> {
  /** The option chosen, or the one it starts on where none is. */
  read: () => T;
  /** Goes to the option `search` holds, or to the one it starts on, without announcing it: whoever sets several
   * redraws once. */
  follow: (search: string) => void;
  /** Writes the option chosen into a copy of `search`, whose param is left out for the one it starts on. */
  write: (search: string) => string;
}

/** Offers a setting's options in its select, each a value and its label, starting on `initial`. A value that is
 * an object needs `idOf`, which names its option in the markup and the address. */
export function createSetting<T>(
  select: HTMLSelectElement,
  param: SettingParam,
  options: readonly (readonly [T, string])[],
  initial: T,
  idOf: (value: T) => string = String,
): Setting<T> {
  const values = new Map(options.map(([value]) => [idOf(value), value]));
  fillSelect(
    select,
    options.map(([value, label]) => [idOf(value), label]),
    idOf(initial),
  );
  return {
    read: () => values.get(select.value) ?? initial,
    follow: (search) => {
      const held = new URLSearchParams(search).get(param);
      select.value = held !== null && values.has(held) ? held : idOf(initial);
    },
    write: (search) => withParam(param, select.value === idOf(initial) ? null : select.value, search),
  };
}

/** Opens and closes a card's settings popup from its gear button. */
export function initSettings(button: HTMLButtonElement, panel: HTMLElement): void {
  const setOpen = (open: boolean): void => {
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  button.addEventListener("click", () => setOpen(Boolean(panel.hidden)));
  document.addEventListener("click", (event) => {
    const { target } = event;
    const inside = target instanceof Node && (panel.contains(target) || button.contains(target));
    if (!panel.hidden && !inside) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || panel.hidden) return;
    setOpen(false);
    button.focus();
  });
}
