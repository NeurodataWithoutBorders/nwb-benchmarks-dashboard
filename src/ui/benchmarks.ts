// The Benchmarks page: the four figure cards, each a plot or a table of what the search selects, with settings
// of its own. The address holds which view each card shows and its settings (figureParams.ts).

import { errorMessage } from "@brain-bbqs/utils";
import type { Column } from "../lib/tsv";
import type { Database } from "../lib/database";
import { FAMILIES, showsFamily, type FamilyView } from "../lib/families";
import { viewParam } from "../lib/figureParams";
import { incrementalSlicing } from "../lib/figures/incremental";
import { methodRankings } from "../lib/figures/rankings";
import { DEFAULT_NETWORK_METRIC, fileOpenTraffic, slicingTraffic } from "../lib/figures/traffic";
import { VERSION_AXES, performanceAcrossVersions, type VersionsBenchmark } from "../lib/figures/versions";
import {
  applyFilters,
  withDatedEnvironments,
  type Dataset,
  type EnvironmentChoice,
  type FigureId,
} from "../lib/filters";
import { NETWORK_METRIC_LABELS } from "../lib/methods";
import { SOURCE_DATA_URL } from "../lib/sourceLinks";
import { withParam } from "../lib/url";
import type { Address } from "./address";
import { clearFigure, drawFigure, emptyFigure, type FigureOptions, type FigureSpec } from "./charts/plot";
import { readTheme } from "./charts/theme";
import type { BenchmarksElements, FigureCardElements } from "./elements";
import { INCREMENTAL_COLUMNS, incrementalFigure, incrementalRows, type TimeAxis } from "./figures/incremental";
import { RANKINGS_COLUMNS, rankingsFigure, rankingsRows, type HeatmapScale } from "./figures/rankings";
import { TRAFFIC_COLUMNS, trafficFigure, trafficRows } from "./figures/traffic";
import {
  VERSIONS_COLUMNS,
  VERSION_CHANGES_COLUMNS,
  versionChangeRows,
  versionsFigure,
  versionsRows,
} from "./figures/versions";
import { setNote } from "./notes";
import { createSetting, initSettings, type Setting } from "./settings";
import { downloadTsv, fillTable } from "./table";

/** The width to lay a card's figure out at, with a fallback where layout is unavailable (tests). */
function figureWidth(card: FigureCardElements): number {
  const width = Math.floor(card.plot.clientWidth || card.card.clientWidth);
  return width > 0 ? width : 900;
}

/** The figures' settings, each starting as the manuscript's figures have it. */
function createFigureSettings(els: BenchmarksElements) {
  const environmentOptions: [EnvironmentChoice, string][] = [
    ["dated", "The paper's dated ones"],
    ["searched", "As searched"],
  ];
  return {
    heatmapScale: createSetting<HeatmapScale>(
      els.rankings.scale,
      "rankings-scale",
      [
        ["paper", "Fixed"],
        ["data", "Fitted to the data"],
      ],
      "paper",
    ),
    networkMetric: createSetting(
      els.traffic.metric,
      "traffic-metric",
      Object.entries(NETWORK_METRIC_LABELS),
      DEFAULT_NETWORK_METRIC,
    ),
    preloaded: createSetting(
      els.traffic.preload,
      "traffic-preload",
      [
        [false, "Not preloaded"],
        [true, "Preloaded"],
      ],
      false,
    ),
    versionsBenchmark: createSetting<VersionsBenchmark>(
      els.versions.benchmark,
      "versions-benchmark",
      [
        ["time_remote_file_reading", "Remote file opening, PyNWB"],
        ["time_remote_slicing", "Remote slicing, PyNWB (largest slice)"],
      ],
      "time_remote_file_reading",
    ),
    versionAxis: createSetting(
      els.versions.axis,
      "versions-axis",
      VERSION_AXES.map((axis) => [axis, axis.label]),
      VERSION_AXES[0],
      (axis) => axis.id,
    ),
    versionsEnvironments: createSetting(
      els.versions.environments,
      "versions-environments",
      environmentOptions,
      "dated",
    ),
    incrementalEnvironments: createSetting(
      els.incremental.environments,
      "incremental-environments",
      environmentOptions,
      "dated",
    ),
    timeAxis: createSetting<TimeAxis>(
      els.incremental.scale,
      "incremental-scale",
      [
        ["log", "Logarithmic"],
        ["linear", "Linear"],
      ],
      "log",
    ),
  };
}

interface BenchmarksPageOptions {
  address: Address;
  /** Which panels the Backend / PyNWB switch shows. */
  familyView: () => FamilyView;
  /** Whether the panels are lettered, as the manuscript's are. */
  lettered: () => boolean;
}

interface BenchmarksPage {
  /** Draws every card from the results a search selects, in the view and with the settings the address holds. */
  render: (db: Database, selected: Dataset) => void;
}

export function createBenchmarksPage(
  els: BenchmarksElements,
  { address, familyView, lettered }: BenchmarksPageOptions,
): BenchmarksPage {
  let db: Database | null = null;
  let dataset: Dataset | null = null;
  /** The search's selection across the paper's dated environments, computed when a card first asks. */
  let dated: Dataset | null = null;
  const settings = createFigureSettings(els);

  /** Draws a card's figure and fills its table, or says why there is nothing to show. */
  function finish<T>(
    card: FigureCardElements,
    name: string,
    columns: Column<T>[],
    rows: T[],
    empty: string,
    build: (options: FigureOptions) => FigureSpec,
  ): void {
    const options: FigureOptions = {
      width: figureWidth(card),
      theme: readTheme(),
      letters: lettered(),
    };
    setNote(card.note, rows.length ? null : empty);
    if (card.viewPlot.checked)
      drawFigure(card.plot, rows.length ? build(options) : emptyFigure(options.theme, empty), name, SOURCE_DATA_URL);
    fillTable(card.table, columns, rows);
    card.tsvBtn.disabled = rows.length === 0;
    card.tsvBtn.onclick = () => downloadTsv(`${name}.tsv`, columns, rows);
  }

  function renderRankingsCard(data: Dataset): void {
    const view = familyView();
    const panels = methodRankings(data).filter((panel) => showsFamily(view, panel.family));
    const rows = rankingsRows(panels);
    finish(
      els.rankings,
      "method-rankings",
      RANKINGS_COLUMNS,
      rows,
      "No remote file-opening or slicing results match the search.",
      (options) => rankingsFigure(panels, settings.heatmapScale.read(), options),
    );
  }

  function renderTrafficCard(data: Dataset): void {
    const metric = settings.networkMetric.read();
    const view = familyView();
    const fileOpen = FAMILIES.filter((family) => showsFamily(view, family)).map((family) =>
      fileOpenTraffic(data, family, metric),
    );
    const slicing = showsFamily(view, "pynwb") ? slicingTraffic(data, settings.preloaded.read(), metric) : null;
    finish(
      els.traffic,
      "network-traffic-vs-runtime",
      TRAFFIC_COLUMNS,
      trafficRows(fileOpen, slicing),
      "No pairs of network-tracking and timing results match the search.",
      (options) => trafficFigure(fileOpen, slicing, options),
    );
  }

  function renderVersionsCard(data: Dataset): void {
    const card = els.versions;
    const axis = settings.versionAxis.read();
    const figure = performanceAcrossVersions(data, settings.versionsBenchmark.read(), axis.id);
    const rows = versionsRows(figure);
    finish(
      card,
      "performance-across-versions",
      VERSIONS_COLUMNS,
      rows,
      "No PyNWB timing results match the search.",
      (options) => versionsFigure(figure, axis.label, options),
    );
    if (rows.length && figure.groups.length < 2) {
      setNote(
        card.note,
        `The selection holds a single ${axis.id === "environment" ? "software environment" : axis.label}: widen the search to compare several.`,
      );
    }
    const changes = versionChangeRows(figure);
    fillTable(card.changesTable, VERSION_CHANGES_COLUMNS, changes);
    card.changesTsvBtn.disabled = changes.length === 0;
    card.changesTsvBtn.onclick = () =>
      downloadTsv("performance-across-versions-changes.tsv", VERSION_CHANGES_COLUMNS, changes);
  }

  function renderIncrementalCard(data: Dataset): void {
    const panels = incrementalSlicing(data);
    finish(
      els.incremental,
      "incremental-slicing",
      INCREMENTAL_COLUMNS,
      incrementalRows(panels),
      "No incremental slicing results match the search. The benchmark first ran in the 2026-10-07 environment.",
      (options) => incrementalFigure(panels, settings.timeAxis.read(), options),
    );
  }

  /** The cards whose every panel is PyNWB, hidden when only the backend is shown. */
  const pynwbOnly = new Set<FigureId>(["versions", "incremental"]);

  /** The cards that compare environments, each with the choice of which ones it draws. */
  const environmentChoices = new Map<FigureId, Setting<EnvironmentChoice>>([
    ["versions", settings.versionsEnvironments],
    ["incremental", settings.incrementalEnvironments],
  ]);

  /** Whether a card set to the dated environments has to draw the search's instead (figureData). */
  function fallsBack(figure: FigureId): boolean {
    const choice = environmentChoices.get(figure)?.read() ?? "searched";
    if (!db || !dataset || choice === "searched") return false;
    dated ??= applyFilters(db, withDatedEnvironments(dataset.state));
    return dated.runs.length === 0 && dataset.runs.length > 0;
  }

  /** The data a figure draws: the search's, or for a card set to the dated environments, the search's
   * selection across those in place of whichever environment it names. A machine that never ran a
   * dated environment would leave such a card empty, so it then draws the search's own. */
  function figureData(figure: FigureId): Dataset | null {
    const choice = environmentChoices.get(figure)?.read() ?? "searched";
    return choice === "searched" || fallsBack(figure) ? dataset : dated;
  }

  const renderers: [FigureCardElements, (data: Dataset) => void, FigureId][] = [
    [els.rankings, renderRankingsCard, "rankings"],
    [els.traffic, renderTrafficCard, "traffic"],
    [els.versions, renderVersionsCard, "versions"],
    [els.incremental, renderIncrementalCard, "incremental"],
  ];

  function renderFigure(card: FigureCardElements, render: (data: Dataset) => void, figure: FigureId): void {
    const data = figureData(figure);
    if (!data) return;
    card.card.hidden = pynwbOnly.has(figure) && !showsFamily(familyView(), "pynwb");
    if (card.card.hidden) return;
    try {
      render(data);
      if (card.note.hidden && fallsBack(figure))
        setNote(card.note, "None of the paper's dated environments match the search, so this draws the search's own.");
    } catch (error) {
      console.error(error);
      clearFigure(card.plot);
      setNote(card.note, `This figure could not be drawn: ${errorMessage(error)}`);
    }
  }

  /** The views a card has beyond its plot and table, each by the radio button that shows it. */
  const extraViews = new Map<FigureCardElements, [HTMLInputElement, HTMLElement][]>([
    [els.versions, [[els.versions.viewChanges, els.versions.changesView]]],
  ]);

  function viewsOf(card: FigureCardElements): [HTMLInputElement, HTMLElement][] {
    return [[card.viewPlot, card.plot], [card.viewTable, card.tableView], ...(extraViews.get(card) ?? [])];
  }

  /** Shows the view of a card that the address holds, or its plot. */
  function followView(card: FigureCardElements, figure: FigureId): void {
    const held = new URLSearchParams(address.search()).get(viewParam(figure));
    const views = viewsOf(card);
    const [shown] = views.find(([radio]) => radio.value === held) ?? views[0];
    for (const [radio, view] of views) {
      radio.checked = radio === shown;
      view.hidden = radio !== shown;
    }
  }

  for (const renderer of renderers) {
    const [card, , figure] = renderer;
    initSettings(card.settingsBtn, card.settings);
    for (const control of card.card.querySelectorAll("select"))
      control.addEventListener("change", () => {
        address.write(Object.values(settings).reduce((search, setting) => setting.write(search), address.search()));
        renderFigure(...renderer);
      });
    for (const [radio] of viewsOf(card))
      radio.addEventListener("change", () => {
        const view = radio === card.viewPlot ? null : radio.value;
        address.write(withParam(viewParam(figure), view, address.search()), { step: true });
        followView(card, figure);
        if (card.viewPlot.checked) renderFigure(...renderer);
      });
  }

  // Redraws a figure when its width changes, so its layout follows the card.
  const widths = new Map<Element, number>();
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = Math.round(entry.contentRect.width);
        const previous = widths.get(entry.target);
        widths.set(entry.target, width);
        if (previous === undefined || previous === width || width === 0) continue;
        const match = renderers.find(([card]) => card.plot === entry.target);
        if (match) renderFigure(...match);
      }
    });
    for (const [card] of renderers) observer.observe(card.plot);
  }

  function render(loaded: Database, selected: Dataset): void {
    if (selected !== dataset) dated = null;
    db = loaded;
    dataset = selected;
    for (const setting of Object.values(settings)) setting.follow(address.search());
    for (const [card, , figure] of renderers) followView(card, figure);
    for (const renderer of renderers) renderFigure(...renderer);
  }

  return { render };
}
