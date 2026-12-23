// The dashboard once results are loaded: the summary, the search, and the page the URL names (pages.ts), the
// four figure cards, the machines or the software environments, each recomputed from the filtered data
// whenever the search or its own controls change. The manuscript's figures are a search like any other,
// which the header's toggle sets (and the old `?manuscript` link leads to); while the search is that one,
// the toggle shows as on and the panels are lettered.

import { h } from "@brain-bbqs/ui";
import type { Column } from "../lib/tsv";
import { latestRunDate, type Database } from "../lib/database";
import { familyFromSearch, familySearch, isFamilyView, showsFamily, type FamilyView } from "../lib/families";
import { incrementalSlicing } from "../lib/figures/incremental";
import { methodRankings } from "../lib/figures/rankings";
import { DEFAULT_NETWORK_METRIC, fileOpenTraffic, slicingTraffic } from "../lib/figures/traffic";
import { VERSION_AXES, performanceAcrossVersions, type VersionsBenchmark } from "../lib/figures/versions";
import {
  MANUSCRIPT_DESCRIPTION,
  applyFilters,
  datasetTotals,
  isEnvironmentChoice,
  isManuscriptSearch,
  queryFromSearch,
  querySearch,
  sameSelection,
  withDatedEnvironments,
  type Dataset,
  type EnvironmentChoice,
  type FigureId,
  type FilterState,
  type Totals,
} from "../lib/filters";
import { NETWORK_METRIC_LABELS } from "../lib/methods";
import { pageFromSearch, pageSearch, pageTitle, type Page } from "../lib/pages";
import { MANUSCRIPT_QUERY, buildSearchIndex, compileQuery, type SearchIndex } from "../lib/search";
import { recordsSourceLink, resultsFolderUrl } from "../lib/sourceLinks";
import { clearFigure, drawFigure, emptyFigure, type FigureOptions, type FigureSpec } from "./charts/plot";
import { readTheme } from "./charts/theme";
import type { AppElements, FigureCardElements } from "./elements";
import { createEnvironmentsPage } from "./environments";
import { createMachinesPage } from "./machines";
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
import { initSearch } from "./search";
import { initSettings } from "./settings";
import { downloadTsv, fillTable } from "./table";

/** Where the modebar's "View source data on GitHub" button goes: the records every figure is drawn from. */
export const SOURCE_DATA_URL = resultsFolderUrl("results");

const TOTALS: [keyof Totals, string][] = [
  ["runs", "Records"],
  ["machines", "Machines"],
  ["environments", "Environments"],
  ["benchmarks", "Benchmarks"],
  ["cases", "Test cases"],
];

/** The totals that open the page listing what they count, and the link's title. */
const TOTAL_PAGES: Partial<Record<keyof Totals, [Page, string]>> = {
  machines: ["machines", "Show these machines"],
  environments: ["environments", "Show these software environments"],
};

function fillSelect(select: HTMLSelectElement, options: [string, string][], value: string): void {
  select.replaceChildren(
    ...options.map(([optionValue, label]) => {
      const option = h("option", null, label);
      option.value = optionValue;
      return option;
    }),
  );
  select.value = value;
}

function setNote(note: HTMLElement, text: string | null): void {
  note.hidden = text === null;
  note.textContent = text ?? "";
}

/** The width to lay a card's figure out at, with a fallback where layout is unavailable (tests). */
function figureWidth(card: FigureCardElements): number {
  const width = Math.floor(card.plot.clientWidth || card.card.clientWidth);
  return width > 0 ? width : 900;
}

export interface DashboardOptions {
  /** Downloads the published results again, for the refresh button. */
  refresh: () => Promise<Database>;
}

export interface Dashboard {
  /** Shows a newly loaded database: the URL's search, or the manuscript's at an old `?manuscript` link. */
  show: (db: Database) => void;
  /** Says something about the results under the totals, such as that they could not be checked. */
  note: (text: string) => void;
}

export function createDashboard(
  els: AppElements,
  location: { search: string; hash: string; pathname: string },
  { refresh }: DashboardOptions,
): Dashboard {
  let db: Database | null = null;
  let index: SearchIndex = new Map();
  let dataset: Dataset | null = null;
  /** The search's selection across the paper's dated environments, computed when a card first asks. */
  let dated: Dataset | null = null;
  /** What the manuscript's search selects in the loaded results, to tell when the search is that one. */
  let manuscriptState: FilterState | null = null;
  /** Whether the search selects what the manuscript's does. */
  let manuscript = false;
  const familyRadios = [els.family.all, els.family.backend, els.family.pynwb];

  /** The Backend / PyNWB switch's choice; the manuscript's search hides it and shows every panel. */
  function familyView(): FamilyView {
    if (manuscript) return "all";
    const value = familyRadios.find((radio) => radio.checked)?.value ?? "all";
    return isFamilyView(value) ? value : "all";
  }

  fillSelect(
    els.rankings.scale,
    [
      ["paper", "Fixed"],
      ["data", "Fitted to the data"],
    ],
    "paper",
  );
  fillSelect(els.traffic.metric, Object.entries(NETWORK_METRIC_LABELS), DEFAULT_NETWORK_METRIC);
  fillSelect(
    els.traffic.preload,
    [
      ["false", "Not preloaded"],
      ["true", "Preloaded"],
    ],
    "false",
  );
  fillSelect(
    els.versions.benchmark,
    [
      ["time_remote_file_reading", "Remote file opening, PyNWB"],
      ["time_remote_slicing", "Remote slicing, PyNWB (largest slice)"],
    ],
    "time_remote_file_reading",
  );
  fillSelect(
    els.versions.axis,
    VERSION_AXES.map((axis) => [axis.id, axis.label]),
    "environment",
  );
  const environmentChoices: [EnvironmentChoice, string][] = [
    ["dated", "The paper's dated ones"],
    ["searched", "As searched"],
  ];
  fillSelect(els.versions.environments, environmentChoices, "dated");
  fillSelect(els.incremental.environments, environmentChoices, "dated");
  fillSelect(
    els.incremental.scale,
    [
      ["log", "Logarithmic"],
      ["linear", "Linear"],
    ],
    "log",
  );

  const search = initSearch(els.search, (query) => setQuery(query));
  describeManuscriptToggle();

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
      letters: manuscript,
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
      (options) => rankingsFigure(panels, els.rankings.scale.value as HeatmapScale, options),
    );
  }

  function renderTrafficCard(data: Dataset): void {
    const metric = els.traffic.metric.value;
    const view = familyView();
    const fileOpen = (["backend", "pynwb"] as const)
      .filter((family) => showsFamily(view, family))
      .map((family) => fileOpenTraffic(data, family, metric));
    const slicing = showsFamily(view, "pynwb")
      ? slicingTraffic(data, els.traffic.preload.value === "true", metric)
      : null;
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
    const axis = VERSION_AXES.find((candidate) => candidate.id === card.axis.value) ?? VERSION_AXES[0];
    const figure = performanceAcrossVersions(data, card.benchmark.value as VersionsBenchmark, axis.id);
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
      (options) => incrementalFigure(panels, els.incremental.scale.value as TimeAxis, options),
    );
  }

  /** The cards whose every panel is PyNWB, hidden when only the backend is shown. */
  const pynwbOnly = new Set<FigureId>(["versions", "incremental"]);

  /** The cards that compare environments, each with the choice of which ones it draws. */
  const environmentSelects = new Map<FigureId, HTMLSelectElement>([
    ["versions", els.versions.environments],
    ["incremental", els.incremental.environments],
  ]);

  /** Whether a card set to the dated environments has to draw the search's instead (figureData). */
  function fallsBack(figure: FigureId): boolean {
    const choice = environmentSelects.get(figure)?.value ?? "searched";
    if (!db || !dataset || !isEnvironmentChoice(choice) || choice === "searched") return false;
    dated ??= applyFilters(db, withDatedEnvironments(dataset.state));
    return dated.runs.length === 0 && dataset.runs.length > 0;
  }

  /** The data a figure draws: the search's, or for a card set to the dated environments, the search's
   * selection across those in place of whichever environment it names. A machine that never ran a
   * dated environment would leave such a card empty, so it then draws the search's own. */
  function figureData(figure: FigureId): Dataset | null {
    const choice = environmentSelects.get(figure)?.value ?? "searched";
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
      setNote(card.note, `This figure could not be drawn: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const machinesPage = createMachinesPage(els.machines);
  const environmentsPage = createEnvironmentsPage(els.environments);
  const pages: [Page, HTMLDivElement, HTMLAnchorElement][] = [
    ["benchmarks", els.pages.benchmarks, els.pages.benchmarksLink],
    ["machines", els.pages.machines, els.pages.machinesLink],
    ["environments", els.pages.environments, els.pages.environmentsLink],
  ];

  function pageHref(page: Page): string {
    return `${location.pathname}${pageSearch(page, location.search)}${location.hash}`;
  }

  /** A link to a page switches in place, keeping the loaded results; one opened with a modifier is the browser's. */
  function openInPlace(link: HTMLAnchorElement): void {
    link.addEventListener("click", (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      history.pushState(null, "", link.href);
      renderAll();
    });
  }

  /** Shows the URL's page, and points each page's link at it with the search as it stands. */
  function describePages(): Page {
    const page = pageFromSearch(location.search);
    for (const [each, div, link] of pages) {
      div.hidden = each !== page;
      link.href = pageHref(each);
      if (each === page) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    document.body.dataset.page = page;
    document.title = pageTitle(page);
    return page;
  }

  function renderSummary(shown: Dataset): void {
    const totals = datasetTotals(shown);
    const row = h("tr");
    els.summary.totals.tBodies[0].replaceChildren(
      ...TOTALS.map(([key, label]) => {
        const item = row.cloneNode() as HTMLTableRowElement;
        const count = totals[key].toLocaleString("en-US");
        const cell = h("td");
        const page = TOTAL_PAGES[key];
        if (key === "runs") {
          const source = recordsSourceLink(shown.runs);
          const link = h("a", "totals-link", count);
          link.href = source.url;
          link.target = "_blank";
          link.rel = "noopener";
          link.title = source.title;
          cell.append(link);
        } else if (page) {
          const [target, title] = page;
          const link = h("a", "totals-link", count);
          link.href = pageHref(target);
          link.title = title;
          openInPlace(link);
          cell.append(link);
        } else {
          cell.textContent = count;
        }
        item.append(h("th", null, label), cell);
        return item;
      }),
    );
  }

  /** The header button's state, and the tooltip that says what it does. */
  function describeManuscriptToggle(): void {
    const on = manuscript;
    els.manuscriptToggle.setAttribute("aria-pressed", String(on));
    els.manuscriptToggle.setAttribute(
      "aria-label",
      on ? "Clear the manuscript's search for every record" : "Show the manuscript's figures",
    );
    els.manuscriptTooltipText.textContent = on
      ? "The search selects the records the manuscript draws its figures from, panels lettered."
      : "Search for the exact combination of records used in the official manuscript.";
  }

  /** The switch follows the URL, and is hidden while the search is the manuscript's or the page has no figures. */
  function describeFamilySwitch(page: Page): void {
    const view = familyFromSearch(location.search);
    for (const radio of familyRadios) radio.checked = radio.value === view;
    els.family.switch.hidden = manuscript || page !== "benchmarks";
  }

  function renderAll(): void {
    if (!db || !dataset) return;
    const page = describePages();
    describeManuscriptToggle();
    describeFamilySwitch(page);
    renderSummary(dataset);
    if (page === "machines") machinesPage.render(dataset);
    else if (page === "environments") environmentsPage.render(db, dataset);
    else for (const renderer of renderers) renderFigure(...renderer);
  }

  function navigate(search: string): void {
    history.replaceState(null, "", `${location.pathname}${search}${location.hash}`);
    renderAll();
  }

  /** Shows the results a search selects, and whether they are the manuscript's. */
  function setQuery(query: string): void {
    if (!db) return;
    const compiled = compileQuery(query, index);
    dataset = applyFilters(db, compiled.state);
    dated = null;
    manuscript = manuscriptState !== null && sameSelection(compiled.state, manuscriptState);
    search.setNotes(manuscript ? [MANUSCRIPT_DESCRIPTION, ...compiled.problems] : compiled.problems);
    navigate(querySearch(query, location.search, manuscript));
  }

  /** The manuscript's figures: its search, with the manuscript's figure settings. */
  function showManuscript(): void {
    els.rankings.scale.value = "paper";
    els.traffic.metric.value = DEFAULT_NETWORK_METRIC;
    els.traffic.preload.value = "false";
    els.versions.benchmark.value = "time_remote_file_reading";
    els.versions.axis.value = "environment";
    els.versions.environments.value = "dated";
    els.incremental.scale.value = "log";
    els.incremental.environments.value = "dated";
    search.setQuery(MANUSCRIPT_QUERY);
    setQuery(MANUSCRIPT_QUERY);
  }

  for (const radio of familyRadios) {
    radio.addEventListener("change", () => {
      if (radio.checked && isFamilyView(radio.value)) navigate(familySearch(radio.value, location.search));
    });
  }

  els.manuscriptToggle.addEventListener("click", () => {
    if (manuscript) {
      search.setQuery("");
      setQuery("");
    } else showManuscript();
  });

  /** The views a card has beyond its plot and table, each by the radio button that shows it. */
  const extraViews = new Map<FigureCardElements, [HTMLInputElement, HTMLElement][]>([
    [els.versions, [[els.versions.viewChanges, els.versions.changesView]]],
  ]);

  for (const renderer of renderers) {
    const [card] = renderer;
    initSettings(card.settingsBtn, card.settings);
    for (const control of card.card.querySelectorAll("select"))
      control.addEventListener("change", () => renderFigure(...renderer));
    const views: [HTMLInputElement, HTMLElement][] = [
      [card.viewPlot, card.plot],
      [card.viewTable, card.tableView],
      ...(extraViews.get(card) ?? []),
    ];
    const showView = (): void => {
      for (const [radio, view] of views) view.hidden = !radio.checked;
      if (card.viewPlot.checked) renderFigure(...renderer);
    };
    for (const [radio] of views) radio.addEventListener("change", showView);
  }

  // Back and Forward return to the page and search their address holds.
  for (const [, , link] of pages) openInPlace(link);
  window.addEventListener("popstate", () => {
    if (db) showLocation();
  });

  els.summary.refreshBtn.addEventListener("click", () => {
    const button = els.summary.refreshBtn;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    refresh()
      .then((loaded) => {
        setNote(els.summary.note, null);
        show(loaded);
      })
      .catch((error: unknown) => {
        setNote(
          els.summary.note,
          `The results could not be refreshed: ${error instanceof Error ? error.message : String(error)}`,
        );
      })
      .finally(() => {
        button.disabled = false;
        button.removeAttribute("aria-busy");
      });
  });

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

  // Plotly draws in literal colors, so the figures are drawn again when the theme changes.
  new MutationObserver(renderAll).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  if ("matchMedia" in window) window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", renderAll);

  function show(loaded: Database): void {
    db = loaded;
    index = buildSearchIndex(loaded);
    manuscriptState = compileQuery(MANUSCRIPT_QUERY, index).state;
    search.setIndex(index, loaded);
    const latest = latestRunDate(loaded.runs);
    els.summary.updated.textContent = latest ? `Last updated ${latest}` : "";
    showLocation();
  }

  /** The page and search the address holds. */
  function showLocation(): void {
    if (isManuscriptSearch(location.search)) showManuscript();
    else {
      const query = queryFromSearch(location.search);
      search.setQuery(query);
      setQuery(query);
    }
  }

  return { show, note: (text) => setNote(els.summary.note, text) };
}
