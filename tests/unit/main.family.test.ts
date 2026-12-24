// @vitest-environment jsdom
// Boots with `?family=backend`, as a shared link carries it, then flips the Backend / PyNWB switch.
import { beforeAll, describe, expect, it } from "vitest";
import { bootMain, dashboardShown, el } from "./helpers/mainHarness";
import { lastPlot, plotCount } from "./helpers/plotly";

const heatmaps = (): number =>
  lastPlot(el("rankings-plot"))?.data.filter((trace) => trace.type === "heatmap").length ?? 0;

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

  it("draws again only the cards whose panels the switch changes", () => {
    const counts = (): number[] =>
      ["rankings", "traffic", "versions", "incremental"].map((id) => plotCount(el(`${id}-plot`)));
    const [rankings, traffic, versions, incremental] = counts();
    choose("family-pynwb");
    expect(counts()).toEqual([rankings + 1, traffic + 1, versions, incremental]);
    // The PyNWB-only cards come back from being hidden as they were drawn.
    choose("family-backend");
    choose("family-all");
    expect(counts()).toEqual([rankings + 3, traffic + 3, versions, incremental]);
    expect(el("versions-card").hidden).toBe(false);
  });

  it("is hidden while the search is the manuscript's, which shows every panel, and back after", () => {
    choose("family-backend");
    el("manuscript-toggle").click();
    expect(el("family-switch").hidden).toBe(true);
    expect(window.location.search).toMatch(/^\?manuscript=true&test&mock_data&family=backend&q=/);
    expect(el("incremental-card").hidden).toBe(false);
    el("manuscript-toggle").click();
    expect(el("family-switch").hidden).toBe(false);
    expect(el<HTMLInputElement>("family-backend").checked).toBe(true);
    expect(window.location.search).toBe("?test&mock_data&family=backend");
  });
});
