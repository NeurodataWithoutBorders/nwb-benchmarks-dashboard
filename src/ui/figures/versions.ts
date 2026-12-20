// The comparison across versions: per modality, the mean runtime of each PyNWB method across
// environments (or package versions), joined by lines, with 95 % bootstrap intervals, as
// nwb-benchmarks' `plot_performance_across_versions` draws it, and the table of changes from each
// group to the next that it writes beside the figure.

import type { Column } from "../../lib/csv";
import { formatG, formatSeconds } from "../../lib/format";
import type { PerformanceAcrossVersions, VersionChange, VersionPanel, VersionPoint } from "../../lib/figures/versions";
import { NETWORK_METRIC_LABELS, methodColor, methodLabel, methodLineStyle, methodMarker } from "../../lib/methods";
import { axisNames, gridLayout, legendHeight } from "../charts/grid";
import {
  axis,
  baseLayout,
  hoverText,
  panelLabels,
  panelLetter,
  plotText,
  plotlyDash,
  plotlySymbol,
  type FigureOptions,
  type FigureSpec,
  type Trace,
} from "../charts/plot";

function panelTitle(panel: VersionPanel): string {
  if (panel.preloaded === null) return panel.modality;
  return `${panel.modality}, ${panel.preloaded ? "repeated slice read" : "first slice read"}`;
}

function pointHover(method: string, group: string, point: VersionPoint): string {
  return hoverText(`${methodLabel(method)} · ${group}`, [
    { label: `mean (n = ${point.summary.n})`, value: formatSeconds(point.summary.mean) },
    {
      label: "95% interval",
      value: point.interval ? `${formatG(point.interval[0], 3)}–${formatG(point.interval[1], 3)} s` : "–",
    },
    { label: "median", value: formatSeconds(point.summary.median) },
  ]);
}

/** The most characters a group's tick label takes on one line before it goes on two. */
const TICK_LINE = 28;

/** A group's label on one line, or on two split at the " · " that balances them, as more would run into the
 * labels beside it. */
export function tickLines(label: string): string[] {
  const parts = label.split(" · ");
  let lines = [label];
  if (label.length <= TICK_LINE) return lines;
  for (let index = 1; index < parts.length; index++) {
    const split = [parts.slice(0, index).join(" · "), parts.slice(index).join(" · ")];
    if (Math.max(...split.map((line) => line.length)) < Math.max(...lines.map((line) => line.length))) lines = split;
  }
  return lines;
}

export function versionsFigure(
  figure: PerformanceAcrossVersions,
  axisLabel: string,
  { width, theme, letters }: FigureOptions,
): FigureSpec {
  const lines = new Map(figure.groups.map((group) => [group.key, tickLines(group.label)]));
  const labels = new Map([...lines].map(([key, text]) => [key, text.map(plotText).join("<br>")]));
  const categories = figure.groups.map((group) => labels.get(group.key) as string);
  const count = figure.panels.length;
  const columns = Math.max(1, Math.min(count, Math.floor(width / 320)));
  const longest = Math.max(...[...lines.values()].flat().map((line) => line.length));
  const extraLines = Math.max(...[...lines.values()].map((text) => text.length)) - 1;
  // Long labels (environment labels; package versions are short) turn to fit: upright where they take
  // several lines, which would otherwise run into their neighbours'.
  const slanted = longest * 6.5 > (width / columns - 90) / Math.max(1, figure.groups.length);
  const tickAngle = slanted ? (extraLines > 0 ? -90 : -35) : 0;
  const slant = (-tickAngle * Math.PI) / 180;
  const padding = {
    top: 32,
    right: 14,
    bottom: 50 + Math.ceil(longest * 6 * Math.sin(slant) + extraLines * 14 * Math.cos(slant)),
    left: 60,
  };
  const plotWidth = width / columns - padding.left - padding.right;
  const grid = gridLayout({
    width,
    panelHeights: figure.panels.map(() => Math.round(Math.min(320, Math.max(220, plotWidth * 0.62)))),
    minPanelWidth: 320,
    padding,
    bottom: legendHeight(figure.methods.length, width),
  });
  const layout = baseLayout(theme, grid, true);
  const annotations = layout.annotations as Record<string, unknown>[];
  const shown = new Set<string>();
  const data: Trace[] = [];
  figure.panels.forEach((panel, index) => {
    const names = axisNames(index);
    const domain = grid.domains[index];
    layout[names.xaxis] = axis(theme, domain.x, names.y, axisLabel, {
      type: "category",
      categoryorder: "array",
      categoryarray: categories,
      tickangle: tickAngle,
      showgrid: false,
    });
    layout[names.yaxis] = axis(theme, domain.y, names.x, "Time (s)", { rangemode: "tozero" });
    annotations.push(...panelLabels(theme, grid, domain, panelTitle(panel), panelLetter(letters, index), padding));
    for (const series of panel.series) {
      const label = methodLabel(series.method);
      const color = theme.color(methodColor(series.method));
      data.push({
        type: "scatter",
        mode: "lines+markers",
        xaxis: names.x,
        yaxis: names.y,
        x: series.points.map((point) => labels.get(point.group) ?? point.group),
        y: series.points.map((point) => point.summary.mean),
        error_y: {
          type: "data",
          symmetric: false,
          array: series.points.map((point) => (point.interval ? point.interval[1] - point.summary.mean : 0)),
          arrayminus: series.points.map((point) => (point.interval ? point.summary.mean - point.interval[0] : 0)),
          color,
          thickness: 1.2,
          width: 3,
        },
        line: { color, dash: plotlyDash(methodLineStyle(series.method)), width: 2 },
        marker: { color, symbol: plotlySymbol(methodMarker(series.method)), size: 8 },
        name: label,
        legendgroup: label,
        showlegend: !shown.has(label),
        customdata: series.points.map((point) =>
          pointHover(
            series.method,
            figure.groups.find((group) => group.key === point.group)?.label ?? point.group,
            point,
          ),
        ),
        hovertemplate: "%{customdata}<extra></extra>",
      });
      shown.add(label);
    }
  });
  return { data, layout };
}

export interface VersionsRow {
  group: string;
  method: string;
  modality: string;
  preloaded: boolean | null;
  point: VersionPoint;
}

export function versionsRows(figure: PerformanceAcrossVersions): VersionsRow[] {
  const labels = new Map(figure.groups.map((group) => [group.key, group.label]));
  return figure.panels.flatMap((panel) =>
    panel.series.flatMap((series) =>
      series.points.map((point) => ({
        group: labels.get(point.group) ?? point.group,
        method: series.method,
        modality: panel.modality,
        preloaded: panel.preloaded,
        point,
      })),
    ),
  );
}

export const VERSIONS_COLUMNS: Column<VersionsRow>[] = [
  { label: "Group", value: (row) => row.group },
  { label: "Method", value: (row) => methodLabel(row.method) },
  { label: "Method (benchmark name)", value: (row) => row.method },
  { label: "Modality", value: (row) => row.modality },
  { label: "Preloaded", value: (row) => row.preloaded },
  { label: "n", value: (row) => row.point.summary.n },
  { label: "Mean (s)", value: (row) => row.point.summary.mean },
  { label: "95% low (s)", value: (row) => row.point.interval?.[0] ?? null },
  { label: "95% high (s)", value: (row) => row.point.interval?.[1] ?? null },
  { label: "Median (s)", value: (row) => row.point.summary.median },
  { label: "Std (s)", value: (row) => row.point.summary.std },
];

export interface VersionChangeRow {
  from: string;
  to: string;
  change: VersionChange;
}

export function versionChangeRows(figure: PerformanceAcrossVersions): VersionChangeRow[] {
  const labels = new Map(figure.groups.map((group) => [group.key, group.label]));
  return figure.changes.map((change) => ({
    from: labels.get(change.from) ?? change.from,
    to: labels.get(change.to) ?? change.to,
    change,
  }));
}

const DOWNLOADED = NETWORK_METRIC_LABELS.amount_downloaded_in_bytes;
const PACKETS = NETWORK_METRIC_LABELS.total_traffic_in_number_of_web_packets;

export const VERSION_CHANGES_COLUMNS: Column<VersionChangeRow>[] = [
  { label: "From", value: (row) => row.from },
  { label: "To", value: (row) => row.to },
  { label: "Method", value: (row) => methodLabel(row.change.method) },
  { label: "Method (benchmark name)", value: (row) => row.change.method },
  { label: "Modality", value: (row) => row.change.modality },
  { label: "Preloaded", value: (row) => row.change.preloaded },
  { label: "n (from)", value: (row) => row.change.before.n },
  { label: "n (to)", value: (row) => row.change.after.n },
  { label: "Mean (s, from)", value: (row) => row.change.before.mean },
  { label: "Mean (s, to)", value: (row) => row.change.after.mean },
  { label: "Change (s)", value: (row) => row.change.absoluteChange },
  { label: "Change (%)", value: (row) => row.change.percentChange },
  { label: "Fold change", value: (row) => row.change.foldChange },
  { label: `${DOWNLOADED} (from)`, value: (row) => row.change.before.network.amount_downloaded_in_bytes },
  { label: `${DOWNLOADED} (to)`, value: (row) => row.change.after.network.amount_downloaded_in_bytes },
  { label: `${DOWNLOADED} change (%)`, value: (row) => row.change.networkPercentChange.amount_downloaded_in_bytes },
  { label: `${PACKETS} (from)`, value: (row) => row.change.before.network.total_traffic_in_number_of_web_packets },
  { label: `${PACKETS} (to)`, value: (row) => row.change.after.network.total_traffic_in_number_of_web_packets },
  {
    label: `${PACKETS} change (%)`,
    value: (row) => row.change.networkPercentChange.total_traffic_in_number_of_web_packets,
  },
  { label: "Both under 10 ms", value: (row) => row.change.cached },
];
