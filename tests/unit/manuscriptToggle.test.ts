// @vitest-environment jsdom
// The header's manuscript button before the dashboard is up, against hand-built elements.
import { beforeEach, describe, expect, it } from "vitest";
import type { ManuscriptToggleElements } from "../../src/ui/elements";
import { initManuscriptToggle } from "../../src/ui/manuscriptToggle";

let els: ManuscriptToggleElements;

/** Starts the button at an address, with the dashboard still hidden. */
function start(address: string): void {
  history.replaceState(null, "", address);
  initManuscriptToggle(els);
}

const pressed = (): string | null => els.manuscriptToggle.getAttribute("aria-pressed");
const address = (): string => `${location.pathname}${location.search}${location.hash}`;

beforeEach(() => {
  els = {
    manuscriptToggle: document.createElement("button"),
    manuscriptTooltipText: document.createElement("span"),
    dashboard: document.createElement("div"),
  };
  els.dashboard.hidden = true;
});

describe("the manuscript button before the dashboard is up", () => {
  it.each([
    ["/", "false", "Show the manuscript's figures"],
    ["/?manuscript", "true", "Clear the manuscript's search for every record"],
  ])("starts as the address %s has it", (url, state, label) => {
    start(url);
    expect(pressed()).toBe(state);
    expect(els.manuscriptToggle.getAttribute("aria-label")).toBe(label);
  });

  it("puts a click into the address in place of any search, and takes it back on a second", () => {
    start("/app/?test&q=machine%3Aa&family=backend#here");
    els.manuscriptToggle.click();
    expect(address()).toBe("/app/?manuscript=true&test&family=backend#here");
    expect(pressed()).toBe("true");
    expect(els.manuscriptTooltipText.textContent).toMatch(/^The search selects the records the manuscript/);
    els.manuscriptToggle.click();
    expect(address()).toBe("/app/?test&family=backend#here");
    expect(pressed()).toBe("false");
  });

  it.each([
    [
      "on, putting the figure settings back where they start",
      "/?traffic-view=table&traffic-metric=a",
      "/?manuscript=true&traffic-view=table",
    ],
    ["off, leaving them", "/?manuscript=true&traffic-metric=a", "/?traffic-metric=a"],
  ])("turns %s", (_, before, after) => {
    start(before);
    els.manuscriptToggle.click();
    expect(address()).toBe(after);
  });

  it("leaves a click to the dashboard once that is up", () => {
    start("/?q=machine%3Aa");
    els.dashboard.hidden = false;
    els.manuscriptToggle.click();
    expect(address()).toBe("/?q=machine%3Aa");
    expect(pressed()).toBe("false");
  });
});
