// @vitest-environment jsdom
// Boots at a copied address that holds the figure cards' views and settings, then changes them and goes Back and
// Forward between them.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { bootMain, dashboardShown, el } from "./helpers/mainHarness";
import { plotCount } from "./helpers/plotly";

const BOOTED =
  "?test&mock_data&rankings-view=table&versions-view=changes&versions-axis=pynwb&traffic-view=nonsense" +
  "&traffic-metric=amount_downloaded_in_bytes&incremental-scale=nonsense";

beforeAll(async () => {
  await bootMain(BOOTED);
  await dashboardShown();
});

/** Which view each card shows, by its radio buttons and by what is on the page. */
function views(): Record<string, string | undefined> {
  return Object.fromEntries(
    ["rankings", "traffic", "versions", "incremental"].map((id) => {
      const checked = document.querySelector<HTMLInputElement>(`input[name="${id}-view"]:checked`)?.value;
      const shown = [
        ["plot", `${id}-plot`],
        ["table", `${id}-table-view`],
        ["changes", `${id}-changes-view`],
      ].filter(([, view]) => document.getElementById(view)?.hidden === false);
      expect(shown.map(([view]) => view)).toEqual([checked]);
      return [id, checked];
    }),
  );
}

const column = (table: string, label: string): Set<string | null> => {
  const headings = [...el(table).querySelectorAll("thead tr:last-child th")].map((cell) => cell.textContent);
  const cells = el(table).querySelectorAll(`tbody td:nth-child(${headings.indexOf(label) + 1})`);
  return new Set([...cells].map((cell) => cell.textContent));
};

function select(id: string, value: string): void {
  const element = el<HTMLSelectElement>(id);
  element.value = value;
  element.dispatchEvent(new Event("change"));
}

/** Goes through the browser's history, and waits until the page has followed. */
async function go(steps: number): Promise<void> {
  const arrived = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
  history.go(steps);
  await arrived;
}

describe("main.ts boot at an address with the cards' views and settings", () => {
  it("shows each card's view and settings, or how it starts where the address makes no sense", () => {
    expect(views()).toEqual({ rankings: "table", traffic: "plot", versions: "changes", incremental: "plot" });
    expect(el<HTMLSelectElement>("traffic-metric").value).toBe("amount_downloaded_in_bytes");
    expect(column("traffic-table", "Network metric")).toEqual(new Set(["amount_downloaded_in_bytes"]));
    expect(el<HTMLSelectElement>("versions-axis").value).toBe("pynwb");
    expect(column("versions-changes-table", "From")).toEqual(new Set(["3.1.2"]));
    expect(el<HTMLSelectElement>("incremental-scale").value).toBe("log");
    expect(plotCount(el("rankings-plot"))).toBe(0);
    expect(window.location.search).toBe(BOOTED);
  });

  it("goes back and forward between the views a card is switched to", async () => {
    el<HTMLInputElement>("traffic-view-table").click();
    expect(new URLSearchParams(window.location.search).get("traffic-view")).toBe("table");
    el<HTMLInputElement>("versions-view-plot").click();
    expect(new URLSearchParams(window.location.search).has("versions-view")).toBe(false);
    expect(views()).toEqual({ rankings: "table", traffic: "table", versions: "plot", incremental: "plot" });

    await go(-1);
    expect(views()).toEqual({ rankings: "table", traffic: "table", versions: "changes", incremental: "plot" });
    await go(-1);
    expect(views()).toEqual({ rankings: "table", traffic: "plot", versions: "changes", incremental: "plot" });
    await go(2);
    expect(views()).toEqual({ rankings: "table", traffic: "table", versions: "plot", incremental: "plot" });
  });

  it("keeps a setting in the address in place, redrawing its card alone", async () => {
    const [entries, drawn] = [history.length, plotCount(el("versions-plot"))];
    select("traffic-metric", "total_transfer_in_bytes");
    expect(new URLSearchParams(window.location.search).has("traffic-metric")).toBe(false);
    expect(column("traffic-table", "Network metric")).toEqual(new Set(["total_transfer_in_bytes"]));
    select("traffic-preload", "true");
    expect(new URLSearchParams(window.location.search).get("traffic-preload")).toBe("true");
    expect(history.length).toBe(entries);
    expect(plotCount(el("versions-plot"))).toBe(drawn);

    // The step before still has the metric the reader had there.
    await go(-1);
    expect(el<HTMLSelectElement>("traffic-metric").value).toBe("amount_downloaded_in_bytes");
    expect(el<HTMLSelectElement>("traffic-preload").value).toBe("false");
    await go(1);
    expect(el<HTMLSelectElement>("traffic-metric").value).toBe("total_transfer_in_bytes");
    expect(el<HTMLSelectElement>("traffic-preload").value).toBe("true");
  });

  it("carries the views and settings through the links to the other pages, and a refresh of the results", async () => {
    const follow = (link: HTMLAnchorElement): void => {
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    };
    const chosen = window.location.search;
    const count = el("summary-totals").querySelector<HTMLAnchorElement>('a[title="Show these machines"]');
    expect(count?.search).toBe(`${chosen}&view=machines`);
    follow(el<HTMLAnchorElement>("page-link-machines"));
    expect(window.location.search).toBe(`${chosen}&view=machines`);
    follow(el<HTMLAnchorElement>("page-link-benchmarks"));
    expect(window.location.search).toBe(chosen);

    el("refresh-btn").click();
    await vi.waitFor(() => expect(el<HTMLButtonElement>("refresh-btn").disabled).toBe(false));
    expect(window.location.search).toBe(chosen);
    expect(views()).toEqual({ rankings: "table", traffic: "table", versions: "plot", incremental: "plot" });
    expect(el<HTMLSelectElement>("traffic-preload").value).toBe("true");
  });
});
