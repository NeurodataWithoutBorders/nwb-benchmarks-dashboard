// Typed lookups for the static skeleton markup in index.html. Every id the app touches is
// registered here, so a renamed or dropped element fails on import (and in the boot smoke test)
// rather than as a null dereference somewhere down the page.
import { getShellElements, required } from "@brain-bbqs/ui";
import type { FigureId } from "../lib/filters";

/** The shell's theme toggle and version stamp, looked up by @brain-bbqs/ui (no account menu here). */
export function getShell() {
  return getShellElements({ themeToggle: "theme-toggle" });
}

/** The parts every figure card has, by the card's id prefix. */
function figureCard(prefix: string) {
  return {
    card: required<HTMLElement>(`${prefix}-card`),
    note: required<HTMLParagraphElement>(`${prefix}-note`),
    viewPlot: required<HTMLInputElement>(`${prefix}-view-plot`),
    viewTable: required<HTMLInputElement>(`${prefix}-view-table`),
    settingsBtn: required<HTMLButtonElement>(`${prefix}-settings-btn`),
    settings: required<HTMLDivElement>(`${prefix}-settings`),
    plot: required<HTMLDivElement>(`${prefix}-plot`),
    tableView: required<HTMLDivElement>(`${prefix}-table-view`),
    table: required<HTMLDivElement>(`${prefix}-table`),
    tsvBtn: required<HTMLButtonElement>(`${prefix}-tsv-btn`),
  };
}

export type FigureCardElements = ReturnType<typeof figureCard>;

export function getElements() {
  return {
    manuscriptToggle: required<HTMLButtonElement>("manuscript-toggle"),
    manuscriptTooltipText: required<HTMLSpanElement>("manuscript-tooltip-text"),

    loadCard: required<HTMLElement>("load-card"),
    loadStatus: required<HTMLParagraphElement>("load-status"),
    loadProgress: required<HTMLDivElement>("load-progress"),
    loadProgressFill: required<HTMLDivElement>("load-progress-fill"),
    loadError: required<HTMLParagraphElement>("load-error"),
    retryLoadBtn: required<HTMLButtonElement>("retry-load-btn"),

    dashboard: required<HTMLDivElement>("dashboard"),
    summary: {
      totals: required<HTMLTableElement>("summary-totals"),
      unreadable: required<HTMLParagraphElement>("summary-unreadable"),
      note: required<HTMLParagraphElement>("summary-note"),
      updated: required<HTMLParagraphElement>("summary-updated"),
      refreshBtn: required<HTMLButtonElement>("refresh-btn"),
    },
    search: {
      form: required<HTMLFormElement>("search-form"),
      input: required<HTMLTextAreaElement>("search-input"),
      list: required<HTMLUListElement>("search-suggestions"),
    },
    family: {
      switch: required<HTMLDivElement>("family-switch"),
      all: required<HTMLInputElement>("family-all"),
      backend: required<HTMLInputElement>("family-backend"),
      pynwb: required<HTMLInputElement>("family-pynwb"),
    },
    outliersToggle: required<HTMLButtonElement>("outliers-toggle"),

    rankings: {
      ...figureCard("rankings"),
      scale: required<HTMLSelectElement>("rankings-scale"),
    },
    traffic: {
      ...figureCard("traffic"),
      metric: required<HTMLSelectElement>("traffic-metric"),
      preload: required<HTMLSelectElement>("traffic-preload"),
    },
    versions: {
      ...figureCard("versions"),
      benchmark: required<HTMLSelectElement>("versions-benchmark"),
      axis: required<HTMLSelectElement>("versions-axis"),
      environments: required<HTMLSelectElement>("versions-environments"),
      viewChanges: required<HTMLInputElement>("versions-view-changes"),
      changesView: required<HTMLDivElement>("versions-changes-view"),
      changesTable: required<HTMLDivElement>("versions-changes-table"),
      changesTsvBtn: required<HTMLButtonElement>("versions-changes-tsv-btn"),
    },
    incremental: {
      ...figureCard("incremental"),
      scale: required<HTMLSelectElement>("incremental-scale"),
      environments: required<HTMLSelectElement>("incremental-environments"),
    },
    pages: {
      benchmarks: required<HTMLDivElement>("benchmarks-page"),
      machines: required<HTMLDivElement>("machines-page"),
      environments: required<HTMLDivElement>("environments-page"),
      benchmarksLink: required<HTMLAnchorElement>("page-link-benchmarks"),
      machinesLink: required<HTMLAnchorElement>("page-link-machines"),
      environmentsLink: required<HTMLAnchorElement>("page-link-environments"),
    },
    machines: {
      card: required<HTMLElement>("machines-card"),
      note: required<HTMLParagraphElement>("machines-note"),
      table: required<HTMLDivElement>("machines-table"),
      tsvBtn: required<HTMLButtonElement>("machines-tsv-btn"),
    },
    environments: {
      card: required<HTMLElement>("environments-card"),
      compareCard: required<HTMLElement>("environments-compare-card"),
      note: required<HTMLParagraphElement>("environments-note"),
      table: required<HTMLDivElement>("environments-table"),
      tsvBtn: required<HTMLButtonElement>("environments-tsv-btn"),
      compareFrom: required<HTMLSelectElement>("environments-compare-from"),
      compareTo: required<HTMLSelectElement>("environments-compare-to"),
      compareSwap: required<HTMLButtonElement>("environments-compare-swap"),
      compareSummary: required<HTMLParagraphElement>("environments-compare-summary"),
      compareHideSame: required<HTMLInputElement>("environments-compare-hide-same"),
      compareNote: required<HTMLParagraphElement>("environments-compare-note"),
      compareTable: required<HTMLDivElement>("environments-compare-table"),
      compareTsvBtn: required<HTMLButtonElement>("environments-compare-tsv-btn"),
    },
  };
}

export type AppElements = ReturnType<typeof getElements>;
export type ManuscriptToggleElements = Pick<AppElements, "manuscriptToggle" | "manuscriptTooltipText" | "dashboard">;
export type LoaderElements = Pick<
  AppElements,
  "loadStatus" | "loadProgress" | "loadProgressFill" | "loadError" | "retryLoadBtn"
>;
export type BenchmarksElements = Pick<AppElements, FigureId>;
export type EnvironmentsElements = AppElements["environments"];
export type MachinesElements = AppElements["machines"];
