// A figure card's settings popup, after dandi/usage-page's: the gear button opens and closes the panel
// of options under it, and a click elsewhere or Escape closes it again.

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
