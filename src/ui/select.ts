// The options of a select, for the ones the markup leaves empty.

import { h } from "@brain-bbqs/ui";

/** Gives a select these options, each a value and its label, and chooses one by its value. */
export function fillSelect(select: HTMLSelectElement, options: [string, string][], value: string): void {
  select.replaceChildren(
    ...options.map(([optionValue, label]) => {
      const option = h("option", null, label);
      option.value = optionValue;
      return option;
    }),
  );
  select.value = value;
}
