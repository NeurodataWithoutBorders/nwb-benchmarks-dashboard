// @vitest-environment jsdom
// The Plotly layer: the subplot grid, the theme's colors, and the wrapper with usage-page's modebar.
import Plotly from "plotly.js-cartesian-dist-min";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axisNames, gridColumns, gridLayout, legendHeight, legendWidth, modebarRoom } from "../../src/ui/charts/grid";
import {
  clearFigure,
  drawFigure,
  emptyFigure,
  hoverText,
  logTickSpacing,
  plotConfig,
  plotText,
  plotlyDash,
  plotlySymbol,
} from "../../src/ui/charts/plot";
import { readTheme, translucent } from "../../src/ui/charts/theme";
import { lastPlot, plotCount } from "./helpers/plotly";

describe("the subplot grid", () => {
  const padding = { top: 30, right: 10, bottom: 50, left: 60 };

  it.each([
    [1000, 3, 3],
    [1000, 2, 2],
    [650, 3, 2],
    [250, 3, 1],
    [1000, 0, 1],
  ])("at %s pixels, puts %s panels at least 300 pixels wide in %s columns", (width, count, columns) => {
    expect(gridColumns(width, count, 300)).toBe(columns);
  });

  it("fits as many columns as the width allows, rows as tall as their tallest panel", () => {
    const grid = gridLayout({ width: 1000, panelHeights: [100, 200, 150], minPanelWidth: 300, padding, bottom: 40 });
    expect(grid.columns).toBe(3);
    // Above the grid, room for the modebar; under it, for the legend.
    expect(grid.height).toBe(24 + 30 + 200 + 50 + 40);
    // Each panel's plot sits inside its cell, below the row's padding.
    expect(grid.domains[0].x).toEqual([60 / 1000, (1000 / 3 - 10) / 1000]);
    expect(grid.domains[0].y).toEqual([1 - 230 / 280, 1 - 30 / 280]);
    expect(grid.fx(100)).toBe(0.1);
    expect(grid.fy(28)).toBe(0.1);
    expect(grid.margin).toEqual({ l: 0, r: 0, t: 24, b: 40 });
  });

  it("leaves room beside the grid for a legend there", () => {
    const grid = gridLayout({
      width: 1200,
      panelHeights: [100, 100],
      minPanelWidth: 300,
      padding,
      bottom: 0,
      right: 200,
    });
    expect(grid.margin.r).toBe(200);
    expect(grid.domains[1].x).toEqual([(500 + 60) / 1000, (1000 - 10) / 1000]);
    expect(grid.fx(100)).toBe(0.1);
  });

  it("stacks panels in one column when the width is narrow, under a modebar wrapped in two rows", () => {
    const grid = gridLayout({ width: 320, panelHeights: [100, 100], minPanelWidth: 400, padding, bottom: 0 });
    expect(grid.columns).toBe(1);
    expect(grid.domains[1].y[1]).toBeLessThan(grid.domains[0].y[0]);
    expect(grid.margin.t).toBe(modebarRoom(320));
    expect(modebarRoom(320)).toBe(2 * modebarRoom(1000));
  });

  it("names subplot axes as Plotly does, and sizes a legend", () => {
    expect(axisNames(0)).toEqual({ x: "x", y: "y", xaxis: "xaxis", yaxis: "yaxis" });
    expect(axisNames(2)).toEqual({ x: "x3", y: "y3", xaxis: "xaxis3", yaxis: "yaxis3" });
    expect(legendHeight(0, 500)).toBe(16);
    expect(legendHeight(7, 500)).toBe(24 + 4 * 22);
    expect(legendHeight(3, 100)).toBe(24 + 3 * 22);
    expect(legendWidth(["HDF5", "Ecephys (file opening)"])).toBe(Math.round(64 + 22 * 7.2));
    expect(legendWidth([])).toBe(64);
  });
});

describe("log axis ticks", () => {
  it.each([
    [1, 100, 1],
    [1, 31.7, 1],
    [1, 30, "D2"],
    [0, 100, "D2"],
  ])("spans %s to %s with ticks every %s", (low, high, expected) => {
    expect(logTickSpacing(low, high)).toBe(expected);
  });
});

describe("the theme", () => {
  it("resolves colors on the page, falling back to the expression where it cannot", () => {
    const theme = readTheme();
    // jsdom does not resolve custom properties, so the tokens come back as they were asked for.
    expect(theme.text).toBe("var(--text)");
    expect(theme.heat).toHaveLength(5);
    expect(theme.color("rgb(1, 2, 3)")).toBe("rgb(1, 2, 3)");
    expect(theme.color("rgb(1, 2, 3)")).toBe("rgb(1, 2, 3)");
    expect(theme.color("red")).toBe("rgb(255, 0, 0)");
    expect(document.body.querySelectorAll("span[aria-hidden='true']")).toHaveLength(1);
  });

  it("makes a color see-through", () => {
    expect(translucent("rgb(10, 20, 30)", 0.2)).toBe("rgba(10, 20, 30, 0.2)");
    expect(translucent("rgba(10,20,30,1)", 0.5)).toBe("rgba(10, 20, 30, 0.5)");
    expect(translucent("var(--x)", 0.5)).toBe("var(--x)");
  });
});

describe("drawing with Plotly", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("swaps the camera for PNG and SVG downloads beside a source-data link, and never offers the cloud", () => {
    const config = plotConfig("figure", "https://example.org/data");
    expect(config.showSendToCloud).toBe(false);
    expect(config.modeBarButtonsToRemove).toEqual(["toImage", "sendChartToCloud"]);
    const [downloads, source] = config.modeBarButtonsToAdd as unknown as {
      name: string;
      click: (gd: unknown) => void;
    }[][];
    expect(downloads.map((button) => button.name)).toEqual(["Download plot as PNG", "Download plot as SVG"]);
    const gd = document.createElement("div");
    downloads[0].click(gd);
    downloads[1].click(gd);
    expect(vi.mocked(Plotly.downloadImage).mock.calls.slice(-2)).toEqual([
      [gd, { format: "png", filename: "figure" }],
      [gd, { format: "svg", filename: "figure" }],
    ]);
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    source[0].click(gd);
    expect(open).toHaveBeenCalledWith("https://example.org/data", "_blank", "noopener");
  });

  it("draws a spec into its element, reports Plotly's failures, and clears it", async () => {
    const target = document.createElement("div");
    const spec = emptyFigure(readTheme(), "Nothing <here>");
    drawFigure(target, spec, "name", "https://example.org");
    expect(plotCount(target)).toBe(1);
    expect(lastPlot(target)?.layout).toBe(spec.layout);
    expect((spec.layout.annotations as { text: string }[])[0].text).toBe("Nothing &lt;here&gt;");

    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(Plotly.react).mockRejectedValueOnce(new Error("no"));
    drawFigure(target, spec, "name", "https://example.org");
    await vi.waitFor(() => expect(error).toHaveBeenCalled());

    target.append(document.createElement("span"));
    clearFigure(target);
    expect(Plotly.purge).toHaveBeenCalledWith(target);
    expect(target.childElementCount).toBe(0);
  });

  it("escapes text from the data, and writes hover text as a heading over lines", () => {
    expect(plotText("a < b & c > d")).toBe("a &lt; b &amp; c &gt; d");
    expect(hoverText("Method <x>", [{ label: "mean", value: "1 s" }])).toBe("<b>Method &lt;x&gt;</b><br>mean: 1 s");
  });

  it("translates line styles and marker shapes", () => {
    expect(plotlyDash("dashed")).toBe("dash");
    expect(plotlyDash("other")).toBe("solid");
    expect(plotlySymbol("triangle")).toBe("triangle-up");
    expect(plotlySymbol("other")).toBe("circle");
  });
});
