// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadTsv, downloadText, fillTable } from "../../src/ui/table";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("fillTable", () => {
  it("builds the table in its container, formatting each kind of value", () => {
    const container = document.createElement("div");
    container.append(document.createElement("p"));
    fillTable(
      container,
      [
        { label: "Name", value: (row: { name: string; value: number | null; flag: boolean }) => row.name },
        { label: "Value", value: (row) => row.value },
        { label: "Flag", value: (row) => row.flag },
        { label: "Custom", value: (row) => row.value, format: () => "custom" },
      ],
      [
        { name: "a", value: 1.23456, flag: true },
        { name: "b", value: null, flag: false },
        { name: "c", value: 7, flag: false },
        { name: "d", value: Number.NaN, flag: false },
      ],
    );
    expect(container.children).toHaveLength(1);
    expect([...container.querySelectorAll("th")].map((cell) => cell.textContent)).toEqual([
      "Name",
      "Value",
      "Flag",
      "Custom",
    ]);
    const cells = [...container.querySelectorAll("tbody tr")].map((row) =>
      [...row.children].map((cell) => cell.textContent),
    );
    expect(cells).toEqual([
      ["a", "1.235", "yes", "custom"],
      ["b", "–", "no", "custom"],
      ["c", "7", "no", "custom"],
      ["d", "–", "no", "custom"],
    ]);
    expect(container.querySelector("td.num")?.textContent).toBe("1.235");
    expect(container.querySelector("table")?.className).toBe("data-table");
  });

  it("lines a heading up with its column's numbers, empty cells included", () => {
    const container = document.createElement("div");
    fillTable(
      container,
      [
        { label: "Name", value: (row: { name: string; count: number | null }) => row.name },
        { label: "Count", value: (row) => row.count },
        { label: "Nothing", value: () => null },
      ],
      [
        { name: "a", count: 3 },
        { name: "b", count: null },
      ],
    );
    expect([...container.querySelectorAll("th")].map((cell) => cell.className)).toEqual(["", "num", ""]);
    expect([...container.querySelectorAll("tbody tr")].map((row) => row.children[1].className)).toEqual(["num", "num"]);
  });

  it("links a cell where its column gives an address, in a new tab", () => {
    const container = document.createElement("div");
    fillTable(
      container,
      [{ label: "Name", value: (row: string) => row, link: (row) => (row === "a" ? "https://example.org/a" : null) }],
      ["a", "b"],
    );
    const cells = [...container.querySelectorAll("tbody td")];
    const link = cells[0].querySelector("a");
    expect([link?.textContent, link?.href, link?.target, link?.rel]).toEqual([
      "a",
      "https://example.org/a",
      "_blank",
      "noopener",
    ]);
    expect([cells[1].querySelector("a"), cells[1].textContent]).toEqual([null, "b"]);
  });

  it("gives a column's heading and cells its class", () => {
    const container = document.createElement("div");
    fillTable(
      container,
      [
        { label: "Name", value: (row: { name: string; count: number }) => row.name, className: "wrap" },
        { label: "Count", value: (row) => row.count, className: "wrap", highlight: () => true },
      ],
      [{ name: "a", count: 1 }],
    );
    expect([...container.querySelectorAll("th, td")].map((cell) => cell.className)).toEqual([
      "wrap",
      "num wrap",
      "wrap",
      "num wrap changed",
    ]);
  });

  it("spans each run of grouped columns with its group's heading, blank over the others", () => {
    const container = document.createElement("div");
    const column = (label: string, group?: string) => ({ label, value: () => label, group });
    fillTable(
      container,
      [column("A"), column("B", "Pair"), column("C", "Pair"), column("D"), column("E", "Single")],
      [{}],
    );
    expect(container.querySelector("table")?.className).toBe("data-table grouped");
    const [groups, headings] = [...container.querySelectorAll("thead tr")];
    expect(groups.className).toBe("group-row");
    expect(
      [...groups.children].map((cell) => [cell.className, cell.textContent, (cell as HTMLTableCellElement).colSpan]),
    ).toEqual([
      ["", "", 1],
      ["group", "Pair", 2],
      ["", "", 1],
      ["group", "Single", 1],
    ]);
    expect([...headings.children].map((cell) => cell.textContent)).toEqual(["A", "B", "C", "D", "E"]);
  });

  it("marks the cells a column highlights", () => {
    const container = document.createElement("div");
    fillTable(
      container,
      [
        { label: "Name", value: (row: { name: string; version: number }) => row.name, highlight: () => false },
        { label: "Version", value: (row) => row.version, highlight: (row) => row.name === "b" },
      ],
      [
        { name: "a", version: 1 },
        { name: "b", version: 2 },
      ],
    );
    const classes = [...container.querySelectorAll("tbody td")].map((cell) => cell.className);
    expect(classes).toEqual(["", "num", "", "num changed"]);
  });
});

describe("sorting a table by its headings", () => {
  interface Row {
    name: string;
    value: number | null;
  }
  const COLUMNS = [
    { label: "Name", value: (row: Row) => row.name },
    { label: "Value", value: (row: Row) => row.value, highlight: () => true },
  ];
  const ROWS: Row[] = [
    { name: "b", value: 10 },
    { name: "a", value: null },
    { name: "c", value: 9 },
    { name: "d", value: 10 },
  ];
  const names = (container: HTMLElement): (string | null)[] =>
    [...container.querySelectorAll("tbody tr")].map((row) => row.children[0].textContent);
  const heading = (container: HTMLElement, label: string): HTMLButtonElement => {
    const found = [...container.querySelectorAll<HTMLButtonElement>("th > button")].find(
      (button) => button.textContent === label,
    );
    if (!found) throw new Error(`no heading sorts by "${label}"`);
    return found;
  };
  const orders = (container: HTMLElement): (string | null)[] =>
    [...container.querySelectorAll("th")].map((cell) => cell.getAttribute("aria-sort"));

  it("goes ascending, descending, then back to the table's own order, and says which", () => {
    const container = document.createElement("div");
    fillTable(container, COLUMNS, ROWS);
    expect(orders(container)).toEqual([null, null]);
    heading(container, "Value").click();
    expect([names(container), orders(container)]).toEqual([
      ["c", "b", "d", "a"],
      [null, "ascending"],
    ]);
    heading(container, "Value").click();
    expect([names(container), orders(container)]).toEqual([
      ["b", "d", "c", "a"],
      [null, "descending"],
    ]);
    heading(container, "Value").click();
    expect([names(container), orders(container)]).toEqual([
      ["b", "a", "c", "d"],
      [null, null],
    ]);
  });

  it("starts ascending on another column, keeping the focus on the heading clicked", () => {
    const container = document.createElement("div");
    document.body.append(container);
    fillTable(container, COLUMNS, ROWS);
    heading(container, "Value").click();
    const name = heading(container, "Name");
    name.focus();
    name.click();
    expect([names(container), orders(container)]).toEqual([
      ["a", "b", "c", "d"],
      ["ascending", null],
    ]);
    expect(document.activeElement).toBe(name);
    container.remove();
  });

  it("stays sorted when filled again, and leaves another table alone", () => {
    const container = document.createElement("div");
    const other = document.createElement("div");
    fillTable(container, COLUMNS, ROWS);
    heading(container, "Name").click();
    heading(container, "Name").click();
    fillTable(container, COLUMNS, [...ROWS, { name: "e", value: 1 }]);
    fillTable(other, COLUMNS, ROWS);
    expect([names(container), orders(container)]).toEqual([
      ["e", "d", "c", "b", "a"],
      ["descending", null],
    ]);
    expect([names(other), orders(other)]).toEqual([
      ["b", "a", "c", "d"],
      [null, null],
    ]);
  });

  it("calls the table sorted while it is, for the stylesheet to leave out the marks against the row before", () => {
    const container = document.createElement("div");
    fillTable(container, COLUMNS, ROWS);
    const table = container.querySelector("table");
    const classes = [table?.className];
    for (let click = 0; click < 3; click++) {
      heading(container, "Name").click();
      classes.push(table?.className);
    }
    expect(classes).toEqual(["data-table", "data-table sorted", "data-table sorted", "data-table"]);
  });

  it("leaves the headings of a group of columns as they are", () => {
    const container = document.createElement("div");
    fillTable(
      container,
      COLUMNS.map((column) => ({ ...column, group: "Both" })),
      ROWS,
    );
    expect([...container.querySelectorAll("thead tr")].map((row) => row.querySelectorAll("button").length)).toEqual([
      0, 2,
    ]);
  });
});

describe("downloads", () => {
  it("saves text through a temporary link", () => {
    const createObjectURL = vi.fn(() => "blob:x");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    downloadText("a.txt", "hello", "text/plain");
    downloadTsv("b.tsv", [{ label: "A", value: (row: number) => row }], [1]);
    expect(click).toHaveBeenCalledTimes(2);
    expect(createObjectURL).toHaveBeenCalledTimes(2);
    expect(document.querySelector("a")).toBeNull();
  });
});
