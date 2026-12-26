// Reads back what the Plotly stand-in (plotlyMock.ts) was asked to draw.
import { el } from "@brain-bbqs/test-utils/vitest";
import Plotly from "plotly.js-cartesian-dist-min";
import { vi } from "vitest";
import type { FigureSpec } from "../../../src/ui/charts/plot";

interface Drawn extends FigureSpec {
  config: Record<string, unknown>;
}

/** The last figure drawn into `target`, or undefined if none was. */
export function lastPlot(target: HTMLElement): Drawn | undefined {
  const calls = vi.mocked(Plotly.newPlot).mock.calls as unknown as [
    HTMLElement,
    FigureSpec["data"],
    FigureSpec["layout"],
    Record<string, unknown>,
  ][];
  const call = calls.filter(([element]) => element === target).at(-1);
  return call ? { data: call[1], layout: call[2], config: call[3] } : undefined;
}

/** How many times a figure has been drawn into `target`. */
export function plotCount(target: HTMLElement): number {
  return vi.mocked(Plotly.newPlot).mock.calls.filter(([element]) => element === target).length;
}

/** How many times each card's figure has been drawn, in the page's order. */
export function plotCounts(): number[] {
  return ["rankings", "traffic", "versions", "incremental"].map((id) => plotCount(el(`${id}-plot`)));
}
