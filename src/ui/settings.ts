// A figure card's settings: the selects that hold them, and the popup they sit in, after dandi/usage-page's,
// which the gear button opens and closes and a click elsewhere or Escape closes again.

import { fillSelect } from "./select";

/** One figure setting, chosen from a select. */
export interface Setting<T> {
  /** The option chosen, or the one it starts on where none is. */
  read: () => T;
  /** Goes back to the option it starts on, without announcing it: whoever resets several redraws once, since a
   * figure drawn twice in one task never finishes (Plotly swaps between the two draws' configs for good). */
  reset: () => void;
}

/** Offers a setting's options in its select, each a value and its label, starting on `initial`. A value that is
 * an object needs `idOf`, which names its option in the markup. */
export function createSetting<T>(
  select: HTMLSelectElement,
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
    reset: () => {
      select.value = idOf(initial);
    },
  };
}

/** Opens and closes a card's settings popup from its gear button. */
export function initSettings(button: HTMLButtonElement, panel: HTMLElement): void {
  const setOpen = (open: boolean): void => {
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  button.addEventListener("click", () => setOpen(panel.hidden));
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
