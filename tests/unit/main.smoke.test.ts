// @vitest-environment jsdom
// Boots the real src/main.ts against the real index.html markup, serving the parity fixture as the
// published bundle, and drives the dashboard and the shell end to end. Besides covering main.ts's
// wiring, this guards the index.html/elements.ts id contract: getShell() and getElements() throw
// on import if any registered id is missing from the page.
import { installObserverStub, routeFetch, throwingStorage } from "@brain-bbqs/test-utils/vitest";
import Plotly from "plotly.js-cartesian-dist-min";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { RESULTS_BUNDLE_URL } from "../../src/lib/bundle";
import { MANUSCRIPT_QUERY } from "../../src/lib/search";
import { THEME_KEY } from "../../src/lib/settings";
import { bootMain, dashboardShown, el, publishedBundleFetch, search } from "./helpers/mainHarness";
import { lastPlot, plotCount } from "./helpers/plotly";

let resizeObservers: ReturnType<typeof installObserverStub>;
let fetched: ReturnType<typeof publishedBundleFetch>;

beforeAll(async () => {
  fetched = publishedBundleFetch();
  await bootMain({
    fetch: fetched,
    beforeImport: () => {
      resizeObservers = { instances: [], restore: () => {} };
      const Original = window.ResizeObserver;
      window.ResizeObserver = class extends Original {
        constructor(callback: ResizeObserverCallback) {
          super(callback);
          resizeObservers.instances.push(this as never);
        }
      };
    },
  });
  await dashboardShown();
});

function select(id: string, value: string): void {
  const element = el<HTMLSelectElement>(id);
  element.value = value;
  element.dispatchEvent(new Event("change"));
}

function annotations(id: string): string[] {
  return ((lastPlot(el(id))?.layout.annotations ?? []) as { text: string }[]).map((annotation) => annotation.text);
}

function totals(): Record<string, string> {
  return Object.fromEntries(
    [...el<HTMLTableElement>("summary-totals").rows].map((row) => [
      row.cells[0].textContent ?? "",
      row.cells[1].textContent ?? "",
    ]),
  );
}

describe("main.ts boot", () => {
  it("renders the shell, and the dashboard in place of the loading card", () => {
    expect(el("version-indicator").textContent).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(el("load-card").hidden).toBe(true);
    expect(fetched.calls[0].init?.cache).toBeUndefined();
  });

  it("totals every record, with the date of the latest", () => {
    expect(Object.keys(totals())).toEqual(["Records", "Machines", "Environments", "Benchmarks", "Test cases"]);
    expect(Number(totals().Records)).toBeGreaterThan(10);
    expect(el("summary-updated").textContent).toMatch(/^Last updated \d{4}-\d{2}-\d{2}$/);
    expect(el("summary-note").hidden).toBe(true);
    expect(window.location.search).toBe("");
  });

  it("links the record count to the records on GitHub, and the machine and environment counts to their pages", () => {
    const [records, machines, environments] = [
      ...el<HTMLTableElement>("summary-totals").querySelectorAll<HTMLAnchorElement>("a.totals-link"),
    ];
    expect(records.href).toBe("https://github.com/NeurodataWithoutBorders/nwb-benchmarks-results/tree/HEAD/results");
    expect([records.target, records.rel]).toEqual(["_blank", "noopener"]);
    expect([machines.href, environments.href].map((href) => new URL(href).search)).toEqual([
      "?view=machines",
      "?view=environments",
    ]);
    expect([machines.target, environments.target]).toEqual(["", ""]);
  });

  it("includes the outliers through the search at the button beside the results' switch", () => {
    const toggle = el<HTMLButtonElement>("outliers-toggle");
    const shown = () => ({
      label: toggle.textContent,
      pressed: toggle.getAttribute("aria-pressed"),
      search: el<HTMLTextAreaElement>("search-input").value,
      address: new URLSearchParams(window.location.search).get("q"),
    });
    const cases = (): number => Number(totals()["Test cases"].replace(",", ""));
    const [label, query, included] = ["Include 2 outliers", "machine:a853f2f", "exclusions:off machine:a853f2f"];
    search(query);
    const without = cases();
    expect(shown()).toEqual({ label, pressed: "false", search: query, address: query });
    toggle.click();
    expect(shown()).toEqual({ label, pressed: "true", search: included, address: included });
    expect(cases() - without).toBe(2);
    toggle.click();
    expect(shown()).toEqual({ label, pressed: "false", search: query, address: query });
    expect(cases()).toBe(without);
  });

  it("offers no outliers where the search selects none", () => {
    search("date:2025-11");
    expect(el("outliers-toggle").hidden).toBe(true);
    search("");
    expect(el("outliers-toggle").hidden).toBe(false);
    expect(el("summary-unreadable").hidden).toBe(true);
  });

  it("draws every figure with Plotly, unlettered outside the manuscript's search", () => {
    expect(lastPlot(el("rankings-plot"))?.data.filter((trace) => trace.type === "heatmap")).toHaveLength(4);
    expect(lastPlot(el("traffic-plot"))?.config.modeBarButtonsToRemove).toEqual(["toImage", "sendChartToCloud"]);
    for (const id of ["rankings", "traffic", "versions", "incremental"]) {
      expect(el(`${id}-note`).hidden).toBe(true);
      expect(annotations(`${id}-plot`)).not.toContain("<b>a)</b>");
    }
  });

  it("redraws a figure for its own controls", () => {
    const before = plotCount(el("versions-plot"));
    select("rankings-scale", "data");
    select("traffic-metric", "total_transfer_in_number_of_packets");
    select("traffic-preload", "true");
    select("versions-benchmark", "time_remote_slicing");
    expect(plotCount(el("versions-plot"))).toBe(before + 1);
    select("versions-axis", "h5py");
    expect((lastPlot(el("incremental-plot"))?.layout.yaxis as { type: string }).type).toBe("log");
    select("incremental-scale", "linear");
    expect((lastPlot(el("incremental-plot"))?.layout.yaxis as { type: string }).type).toBe("linear");
  });

  it("narrows the results from the search, and says what it could not use", () => {
    search("environment:2026-10-07 machin:");
    expect(window.location.search).toBe("?q=environment%3A2026-10-07+machin%3A");
    el("search-input").dispatchEvent(new Event("focus"));
    expect(document.querySelector(".search-note")?.textContent).toBe(
      "There is no machin: filter. Did you mean machine:?",
    );
    expect(totals().Environments).toBe("1");
    // The comparison across versions draws the dated environments whichever one the search names.
    expect(el("versions-note").hidden).toBe(true);
    // As searched, one environment is nothing to compare across.
    select("versions-environments", "searched");
    expect(el("versions-note").textContent).toContain("widen the search to compare several");
    select("versions-environments", "dated");

    search("machine:nobody");
    expect(el("rankings-note").textContent).toContain("No remote file-opening or slicing results match the search.");
    expect(el("traffic-note").textContent).toContain("No pairs of network-tracking and timing results");
    expect(el("incremental-note").textContent).toContain("No incremental slicing results");
    expect(el<HTMLButtonElement>("rankings-tsv-btn").disabled).toBe(true);
    expect(annotations("versions-plot")).toEqual(["No PyNWB timing results match the search."]);

    search("");
    expect(window.location.search).toBe("");
  });

  it("searches for the manuscript's figures from the header's toggle, and leaves them for any other search", () => {
    const toggle = el("manuscript-toggle");
    select("versions-environments", "searched");
    toggle.click();
    expect(window.location.search).toBe(
      "?manuscript=true&q=machine%3A87fee77%2Ca853f2f%2C16b244c+date%3A2025-11-01..2026-11-10+environment%3A2026-10-07",
    );
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(toggle.getAttribute("aria-label")).toBe("Clear the manuscript's search for every record");
    expect(el("manuscript-tooltip-text").textContent).toBe(
      "The search selects the records the manuscript draws its figures from, panels lettered.",
    );
    expect(el<HTMLTextAreaElement>("search-input").value).toBe(MANUSCRIPT_QUERY);
    el("search-input").dispatchEvent(new Event("focus"));
    expect(document.querySelector(".search-note")?.textContent).toMatch(/^The manuscript's search: the LBNL Mac/);
    expect(el<HTMLSelectElement>("versions-environments").value).toBe("dated");
    expect(el<HTMLSelectElement>("rankings-scale").value).toBe("paper");
    expect(el<HTMLSelectElement>("traffic-metric").value).toBe("total_transfer_in_bytes");
    expect(el<HTMLSelectElement>("versions-axis").value).toBe("environment");
    expect(annotations("rankings-plot")).toContain("<b>a)</b>");
    // The comparison across versions takes the dated environments, so it has several to compare.
    expect(el("versions-note").hidden).toBe(true);

    toggle.click();
    expect(window.location.search).toBe("");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(toggle.getAttribute("aria-label")).toBe("Show the manuscript's figures");
    expect(toggle.getAttribute("aria-describedby")).toBe("manuscript-tooltip");
    expect(el("manuscript-tooltip-text").textContent).toBe(
      "Search for the exact combination of records used in the official manuscript.",
    );
    expect(annotations("rankings-plot")).not.toContain("<b>a)</b>");

    // The same selection written another way is the manuscript's too.
    search("environment:42bfe71 date:2025-11-01..2026-11-10 machine:16b244c,87fee77,a853f2f");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(annotations("rankings-plot")).toContain("<b>a)</b>");
    search("");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");

    toggle.click();
    search("pynwb:3");
    expect(window.location.search).toBe("?q=pynwb%3A3");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    search("");
  });

  it("sets every figure setting to the manuscript's, whatever the reader had chosen", () => {
    const selects = [...document.querySelectorAll<HTMLSelectElement>(".settings-panel select")];
    for (const select of selects) select.selectedIndex = select.options.length - 1;
    el("manuscript-toggle").click();
    expect(Object.fromEntries(selects.map((select) => [select.id, select.value]))).toEqual({
      "rankings-scale": "paper",
      "traffic-metric": "total_transfer_in_bytes",
      "traffic-preload": "false",
      "versions-benchmark": "time_remote_file_reading",
      "versions-axis": "environment",
      "versions-environments": "dated",
      "incremental-scale": "log",
      "incremental-environments": "dated",
    });
    el("manuscript-toggle").click();
  });

  it("switches a figure between its plot and its table, and saves the table", () => {
    el<HTMLInputElement>("rankings-view-table").click();
    expect(el("rankings-plot").hidden).toBe(true);
    expect(el("rankings-table-view").hidden).toBe(false);
    expect(el("rankings-table").querySelectorAll("tbody tr").length).toBeGreaterThan(0);
    const drawn = plotCount(el("rankings-plot"));
    select("rankings-scale", "paper");
    // A hidden plot is not drawn again until it is shown.
    expect(plotCount(el("rankings-plot"))).toBe(drawn);

    const createObjectURL = vi.fn(() => "blob:x");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    el("rankings-tsv-btn").click();
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();

    el<HTMLInputElement>("rankings-view-plot").click();
    expect(el("rankings-plot").hidden).toBe(false);
    expect(el("rankings-table-view").hidden).toBe(true);
    expect(plotCount(el("rankings-plot"))).toBe(drawn + 1);

    // A plot left as it was drawn comes back from its table as it is.
    const table = el("rankings-table").firstElementChild;
    el<HTMLInputElement>("rankings-view-table").click();
    el<HTMLInputElement>("rankings-view-plot").click();
    expect(el("rankings-plot").hidden).toBe(false);
    expect(plotCount(el("rankings-plot"))).toBe(drawn + 1);
    expect(el("rankings-table").firstElementChild).toBe(table);
  });

  it("lists the changes from each environment to the next in their own view, and saves them", () => {
    el<HTMLInputElement>("versions-view-changes").click();
    expect(el("versions-plot").hidden).toBe(true);
    expect(el("versions-table-view").hidden).toBe(true);
    expect(el("versions-changes-view").hidden).toBe(false);
    expect(el("versions-changes-table").querySelectorAll("tbody tr").length).toBeGreaterThan(0);
    expect(el<HTMLButtonElement>("versions-changes-tsv-btn").disabled).toBe(false);

    const createObjectURL = vi.fn(() => "blob:x");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    el("versions-changes-tsv-btn").click();
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();

    search("machine:nobody");
    expect(el<HTMLButtonElement>("versions-changes-tsv-btn").disabled).toBe(true);
    search("");

    el<HTMLInputElement>("versions-view-plot").click();
    expect(el("versions-plot").hidden).toBe(false);
    expect(el("versions-changes-view").hidden).toBe(true);
  });

  it.each(["rankings", "traffic", "versions", "incremental"])("redraws the %s figure when its width changes", (id) => {
    const [observer] = resizeObservers.instances;
    const plot = el(`${id}-plot`);
    // As in a browser, only an element the page observes is reported, and it is as wide as the report says.
    const resize = (width: number): void => {
      Object.defineProperty(plot, "clientWidth", { configurable: true, value: width });
      observer.fire(
        observer.observed.filter((each) => each === plot).map((target) => ({ target, contentRect: { width } })),
      );
    };
    resize(500);
    const before = plotCount(plot);
    resize(500);
    resize(0);
    expect(plotCount(plot)).toBe(before);
    resize(640);
    expect(plotCount(plot)).toBe(before + 1);
    // Hidden, a plot has no width; back in view at the width it had, it is as it was drawn.
    resize(0);
    resize(640);
    expect(plotCount(plot)).toBe(before + 1);
    resize(500);
    expect(plotCount(plot)).toBe(before + 2);
  });

  it("says so in place of a figure that cannot be drawn", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(Plotly.newPlot).mockImplementationOnce(() => {
      throw new Error("no room");
    });
    select("incremental-scale", "linear");
    expect(el("incremental-note").textContent).toBe("This figure could not be drawn: no room");
    expect(Plotly.purge).toHaveBeenCalledWith(el("incremental-plot"));
    // The failure cleared the figure, so what it showed before is drawn again though it was the last drawn.
    const before = plotCount(el("incremental-plot"));
    select("incremental-scale", "log");
    expect(plotCount(el("incremental-plot"))).toBe(before + 1);
    expect(el("incremental-note").hidden).toBe(true);

    // What failed is tried again, though nothing it draws from has changed since.
    vi.mocked(Plotly.newPlot).mockImplementationOnce(() => {
      throw new Error("no room");
    });
    select("incremental-scale", "linear");
    expect(el("incremental-note").hidden).toBe(false);
    select("incremental-scale", "linear");
    expect(plotCount(el("incremental-plot"))).toBe(before + 3);
    expect(el("incremental-note").hidden).toBe(true);
    error.mockRestore();
    select("incremental-scale", "log");
  });

  it("downloads the results again in place from the refresh button", async () => {
    const button = el<HTMLButtonElement>("refresh-btn");
    button.click();
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    expect(fetched.calls.at(-1)?.init?.cache).toBe("no-cache");
    expect(el("load-card").hidden).toBe(true);
    expect(el("summary-note").hidden).toBe(true);

    vi.stubGlobal("fetch", routeFetch([]));
    button.click();
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    expect(el("summary-note").textContent).toBe(
      "The results could not be refreshed: The results server could not be reached. Check the connection and try again.",
    );
    vi.stubGlobal(
      "fetch",
      routeFetch([
        { match: RESULTS_BUNDLE_URL, respond: () => new Response("{}", { status: 503, statusText: "Busy" }) },
      ]),
    );
    button.click();
    await vi.waitFor(() => expect(el("summary-note").textContent).toContain("answered 503 Busy"));
    vi.stubGlobal("fetch", fetched);
  });

  it("redraws the figures in the new theme's colors", async () => {
    const before = plotCount(el("traffic-plot"));
    el("theme-toggle").click();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
    await vi.waitFor(() => expect(plotCount(el("traffic-plot"))).toBe(before + 1));
    el("theme-toggle").click();
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("still flips the theme when storage refuses the write, and warns rather than throws", () => {
    const restoreStorage = throwingStorage();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      el("theme-toggle").click();
      expect(document.documentElement.dataset.theme).toBe("dark");
      expect(warn).toHaveBeenCalledWith("Could not save theme preference:", expect.any(Error));
    } finally {
      restoreStorage();
      warn.mockRestore();
    }
  });

  it("carries only the version stamp and the CON mark in its footer, and no BBQS mark", () => {
    const footer = document.querySelector(".page-footer-bar") as HTMLElement;
    expect([...footer.querySelectorAll("a")].map((link) => link.getAttribute("href"))).toEqual([
      "https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard",
      "https://centerforopenneuroscience.org",
    ]);
    expect(document.querySelector('a[href*="brain-bbqs.org"]')).toBeNull();
    expect(document.querySelector("dialog")).toBeNull();
  });
});
