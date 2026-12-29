// @vitest-environment jsdom
// Boots with `?family=backend`, as a shared link carries it, then flips the Backend / PyNWB switch.
import { beforeAll, describe, expect, it } from "vitest";
import { bootMain, dashboardShown, el } from "./helpers/mainHarness";
import { lastPlot } from "./helpers/plotly";

const heatmaps = (): number =>
  lastPlot(el("rankings-plot"))?.data.filter((trace) => trace.type === "heatmap").length ?? 0;

const disabledRadios = (): string[] =>
  [...el("family-switch").querySelectorAll("input")].filter((radio) => radio.disabled).map((radio) => radio.id);

function choose(id: string): void {
  const radio = el<HTMLInputElement>(id);
  radio.checked = true;
  radio.dispatchEvent(new Event("change"));
}

beforeAll(async () => {
  await bootMain("?test&mock_data&family=backend");
  await dashboardShown();
});

describe("main.ts boot with the Backend / PyNWB switch", () => {
  it("shows only the backend panels, and hides the PyNWB-only cards", () => {
    expect(el<HTMLInputElement>("family-backend").checked).toBe(true);
    expect(heatmaps()).toBe(1);
    expect(el("versions-card").hidden).toBe(true);
    expect(el("incremental-card").hidden).toBe(true);
  });

  it("switches to PyNWB and back to all, keeping the choice in the address", () => {
    choose("family-pynwb");
    expect(window.location.search).toBe("?test&mock_data&family=pynwb");
    expect(heatmaps()).toBe(3);
    expect(el("versions-card").hidden).toBe(false);
    choose("family-all");
    expect(window.location.search).toBe("?test&mock_data");
    expect(heatmaps()).toBe(4);
  });

  it("is greyed out at All while the search is the manuscript's, which shows every panel, and back after", () => {
    choose("family-backend");
    el("manuscript-toggle").click();
    expect(el("family-switch").hidden).toBe(false);
    expect(disabledRadios()).toEqual(["family-all", "family-backend", "family-pynwb"]);
    expect(el<HTMLInputElement>("family-all").checked).toBe(true);
    expect(window.location.search).toMatch(/^\?manuscript=true&test&mock_data&family=backend&q=/);
    expect(el("incremental-card").hidden).toBe(false);
    el("manuscript-toggle").click();
    expect(el("family-switch").hidden).toBe(false);
    expect(disabledRadios()).toEqual([]);
    expect(el<HTMLInputElement>("family-backend").checked).toBe(true);
    expect(window.location.search).toBe("?test&mock_data&family=backend");
  });
});
