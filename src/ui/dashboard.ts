// The dashboard once results are loaded: the summary, the search, and the page the URL names (pages.ts). Each
// page is a module of its own (benchmarks.ts, machines.ts, environments.ts), drawn again from the filtered data
// whenever the search changes. The manuscript's figures are a search like any other, which the header's
// toggle sets (and the old `?manuscript` link leads to); while the search is that one, the toggle shows as
// on and the panels are lettered.

import { h } from "@brain-bbqs/ui";
import { errorMessage } from "@brain-bbqs/utils";
import { latestRunDate, type Database } from "../lib/database";
import { FAMILY_VIEWS, familyFromSearch, familySearch, isFamilyView, type FamilyView } from "../lib/families";
import { withoutSettings } from "../lib/figureParams";
import {
  MANUSCRIPT_DESCRIPTION,
  applyFilters,
  datasetTotals,
  isManuscriptSearch,
  queryFromSearch,
  querySearch,
  sameSelection,
  unreadableNote,
  type Dataset,
  type FilterState,
  type Totals,
} from "../lib/filters";
import { PAGES, pageFromSearch, pageSearch, pageTitle, type Page } from "../lib/pages";
import { MANUSCRIPT_QUERY, buildSearchIndex, compileQuery, withOutliers, type SearchIndex } from "../lib/search";
import { recordsSourceLink } from "../lib/sourceLinks";
import type { Address } from "./address";
import { createBenchmarksPage } from "./benchmarks";
import type { AppElements } from "./elements";
import { createEnvironmentsPage } from "./environments";
import { createMachinesPage } from "./machines";
import { describeManuscriptToggle } from "./manuscriptToggle";
import { setNote } from "./notes";
import { describeOutliersToggle } from "./outliersToggle";
import { initSearch } from "./search";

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

/** One page of the dashboard: its part of the document, the header's link to it, and what it draws. */
interface PageView {
  div: HTMLDivElement;
  link: HTMLAnchorElement;
  render: (db: Database, selected: Dataset) => void;
}

interface DashboardOptions {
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
  /** What the manuscript's search selects in the loaded results, to tell when the search is that one. */
  let manuscriptState: FilterState | null = null;
  /** Whether the search selects what the manuscript's does. */
  let manuscript = false;
  /** Whether the search includes the curated outliers. */
  let outliersIncluded = false;
  const familyRadios = FAMILY_VIEWS.map((view) => els.family[view]);

  /** The Backend / PyNWB switch's choice; the manuscript's search hides it and shows every panel. */
  function familyView(): FamilyView {
    if (manuscript) return "all";
    const value = familyRadios.find((radio) => radio.checked)?.value ?? "all";
    return isFamilyView(value) ? value : "all";
  }

  const search = initSearch(els.search, (query) => setQuery(query));

  /** The address for a page's own controls, which redraw what they change themselves. */
  const address: Address = {
    search: () => location.search,
    write: (params, options) => {
      writeAddress(params, options);
      if (db && dataset) renderFrame(db, dataset);
    },
  };
  const benchmarksPage = createBenchmarksPage(els, { address, familyView, lettered: () => manuscript });
  const machinesPage = createMachinesPage(els.machines);
  const environmentsPage = createEnvironmentsPage(els.environments, address);
  const pages: Record<Page, PageView> = {
    benchmarks: {
      div: els.pages.benchmarks,
      link: els.pages.benchmarksLink,
      render: benchmarksPage.render,
    },
    machines: {
      div: els.pages.machines,
      link: els.pages.machinesLink,
      render: (_db, selected) => machinesPage.render(selected),
    },
    environments: {
      div: els.pages.environments,
      link: els.pages.environmentsLink,
      render: environmentsPage.render,
    },
  };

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
    for (const each of PAGES) {
      const { div, link } = pages[each];
      div.hidden = each !== page;
      link.href = pageHref(each);
      if (each === page) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    document.body.dataset.page = page;
    document.title = pageTitle(page);
    return page;
  }

  function renderSummary(loaded: Database, shown: Dataset): void {
    const totals = datasetTotals(shown);
    setNote(els.summary.unreadable, unreadableNote(loaded.skipped.unreadable));
    els.summary.totals.tBodies[0].replaceChildren(
      ...TOTALS.map(([key, label]) => {
        const item = h("tr");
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

  /** The switch follows the URL, and is hidden while the search is the manuscript's or the page has no figures. */
  function describeFamilySwitch(page: Page): void {
    const view = familyFromSearch(location.search);
    for (const radio of familyRadios) radio.checked = radio.value === view;
    els.family.switch.hidden = manuscript || page !== "benchmarks";
  }

  /** Describes what is around the page's own cards, such as the links to the other pages, and returns the page. */
  function renderFrame(loaded: Database, shown: Dataset): Page {
    const page = describePages();
    describeManuscriptToggle(els, manuscript);
    describeFamilySwitch(page);
    describeOutliersToggle(els.outliersToggle, shown.outliers, outliersIncluded);
    renderSummary(loaded, shown);
    return page;
  }

  function renderAll(): void {
    if (!db || !dataset) return;
    pages[renderFrame(db, dataset)].render(db, dataset);
  }

  function writeAddress(params: string, { step = false } = {}): void {
    const url = `${location.pathname}${params}${location.hash}`;
    if (step) history.pushState(null, "", url);
    else history.replaceState(null, "", url);
  }

  function navigate(search: string): void {
    writeAddress(search);
    renderAll();
  }

  /** Shows the results a search selects, and whether they are the manuscript's. */
  function setQuery(query: string): void {
    if (!db) return;
    const compiled = compileQuery(query, index);
    dataset = applyFilters(db, compiled.state);
    outliersIncluded = !compiled.state.applyExclusions;
    manuscript = manuscriptState !== null && sameSelection(compiled.state, manuscriptState);
    search.setNotes(manuscript ? [MANUSCRIPT_DESCRIPTION, ...compiled.problems] : compiled.problems);
    navigate(querySearch(query, location.search, manuscript));
  }

  /** The manuscript's figures: its search, with every figure setting back where it starts. */
  function showManuscript(): void {
    writeAddress(withoutSettings(location.search));
    search.setQuery(MANUSCRIPT_QUERY);
    setQuery(MANUSCRIPT_QUERY);
  }

  for (const radio of familyRadios) {
    radio.addEventListener("change", () => {
      if (radio.checked && isFamilyView(radio.value)) navigate(familySearch(radio.value, location.search));
    });
  }

  els.outliersToggle.addEventListener("click", () => {
    const query = withOutliers(els.search.input.value, !outliersIncluded);
    search.setQuery(query);
    setQuery(query);
  });

  els.manuscriptToggle.addEventListener("click", () => {
    // Until there are results, the address keeps the click for them (manuscriptToggle.ts).
    if (!db) return;
    if (manuscript) {
      search.setQuery("");
      setQuery("");
    } else showManuscript();
  });

  // Back and Forward return to what their address holds.
  for (const { link } of Object.values(pages)) openInPlace(link);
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
        setNote(els.summary.note, `The results could not be refreshed: ${errorMessage(error)}`);
      })
      .finally(() => {
        button.disabled = false;
        button.removeAttribute("aria-busy");
      });
  });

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

  /** The page, the search and the controls' choices the address holds. */
  function showLocation(): void {
    const query = isManuscriptSearch(location.search) ? MANUSCRIPT_QUERY : queryFromSearch(location.search);
    search.setQuery(query);
    setQuery(query);
  }

  return { show, note: (text) => setNote(els.summary.note, text) };
}
