// The search box, after CodyCBakerPhD/website's record search: a combobox, growing to fit a long
// search rather than scrolling it sideways, that suggests filters and
// their values as you type, picked with the mouse or the arrow keys and Enter. The query language
// lives in src/lib/search.ts; this is only the box and its dropdown.

import { h } from "@brain-bbqs/ui";
import type { Database } from "../lib/database";
import { applySuggestion, formatTerm, suggest, type SearchIndex, type Suggestion } from "../lib/search";
import type { AppElements } from "./elements";

type SearchElements = AppElements["search"];

/** How long typing has to pause before the figures follow it. */
export const QUERY_DELAY_MS = 250;

export interface SearchView {
  /** The values the search suggests, once results are loaded; with the database, only the values
   * that the rest of the search leaves records for. */
  setIndex: (index: SearchIndex, db?: Database) => void;
  /** Shows a search without reporting it as typed: on load, or when the manuscript view clears it. */
  setQuery: (query: string) => void;
  /** What the dropdown says above its suggestions: the parts of a search it could not use, or what
   * the manuscript view shows (`manuscript`, which also says so in the empty box). */
  setNotes: (notes: string[], manuscript: boolean) => void;
}

const PLACEHOLDER = "Search every record: machine:, environment:, date:, a package's version, or any text";
const MANUSCRIPT_PLACEHOLDER = "Showing the manuscript's figures. Type a search to see every record instead";

export function initSearch(els: SearchElements, onQuery: (query: string) => void): SearchView {
  const { form, input, list } = els;
  let index: SearchIndex = new Map();
  let db: Database | undefined;
  let notes: string[] = [];
  let suggestions: Suggestion[] = [];
  let active = -1;
  let timer: number | undefined;
  /** Whether the list's text is being selected, which takes the focus from the input. */
  let reading = false;

  /** Grows the box to the lines the search wraps onto, and back. */
  function fit(): void {
    input.style.height = "auto";
    // Hidden, or not laid out, the box measures nothing and keeps its one line.
    const height = input.scrollHeight + input.offsetHeight - input.clientHeight;
    input.style.height = input.scrollHeight > 0 ? `${height}px` : "";
  }

  function report(): void {
    window.clearTimeout(timer);
    onQuery(input.value);
  }

  function reportSoon(): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(report, QUERY_DELAY_MS);
  }

  function highlight(position: number): void {
    active = position;
    list.querySelectorAll<HTMLElement>("[role=option]").forEach((option, at) => {
      option.setAttribute("aria-selected", String(at === position));
      if (at === position) option.scrollIntoView({ block: "nearest" });
    });
    if (position >= 0) input.setAttribute("aria-activedescendant", `${list.id}-${position}`);
    else input.removeAttribute("aria-activedescendant");
  }

  function closeSuggestions(): void {
    list.hidden = true;
    list.replaceChildren();
    suggestions = [];
    input.setAttribute("aria-expanded", "false");
    highlight(-1);
  }

  function choose(position: number): void {
    const suggestion = suggestions.at(position);
    if (!suggestion) return;
    const next = applySuggestion(input.value, input.selectionStart, suggestion);
    input.value = next.query;
    input.setSelectionRange(next.caret, next.caret);
    fit();
    report();
    if (suggestion.complete) closeSuggestions();
    else openSuggestions();
  }

  function option(suggestion: Suggestion, position: number): HTMLLIElement {
    const kind = suggestion.compact ? " search-option-compact" : suggestion.complete ? "" : " search-option-filter";
    const item = h("li", `search-option${kind}`);
    item.id = `${list.id}-${position}`;
    item.setAttribute("role", "option");
    item.setAttribute("aria-selected", "false");
    const term = h("span", "search-option-term");
    term.append(
      h("span", "search-option-key", `${suggestion.key}:`),
      h("span", "search-option-value", suggestion.text.slice(suggestion.key.length + 1)),
    );
    const hint = h("span", suggestion.complete ? "search-option-count" : "search-option-hint", suggestion.hint);
    if (suggestion.compact) item.title = suggestion.hint;
    item.append(...(suggestion.compact ? [term] : [term, hint]));
    item.addEventListener("click", () => choose(position));
    item.addEventListener("mousemove", () => {
      if (active !== position) highlight(position);
    });
    return item;
  }

  /** Examples drawn from the data itself, so each one finds something. */
  function examples(): string[] {
    const first = (key: string, prefix = ""): string[] => {
      const value = index.get(key)?.[0];
      return value ? [formatTerm(key, `${prefix}${value.label}`)] : [];
    };
    return [...first("machine"), ...first("environment"), ...first("date", ">="), ...first("pynwb"), "exclusions:off"];
  }

  function tip(): string {
    return (
      `Try ${examples().join(" or ")}. ` +
      "Different keys must all match, commas give any of several values, as in machine:a,b, and values with spaces are quoted."
    );
  }

  function presentation(className: string, text: string): HTMLLIElement {
    const item = h("li", className, text);
    item.setAttribute("role", "presentation");
    return item;
  }

  function openSuggestions(): void {
    const groups = suggest(input.value, input.selectionStart, index, db);
    suggestions = groups.flatMap((group) => group.suggestions);
    const rows: HTMLLIElement[] = notes.map((note) => presentation("search-note", note));
    let position = 0;
    for (const group of groups) {
      rows.push(presentation("search-group-label", group.label));
      for (const suggestion of group.suggestions) rows.push(option(suggestion, position++));
    }
    rows.push(presentation("search-tip", tip()));
    list.replaceChildren(...rows);
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    highlight(-1);
  }

  input.placeholder = PLACEHOLDER;
  input.addEventListener("input", () => {
    // The search is one line that wraps: a pasted line break is a space.
    if (/[\r\n]/.test(input.value)) {
      const caret = input.selectionStart;
      input.value = input.value.replace(/[\r\n]+/g, " ");
      input.setSelectionRange(caret, caret);
    }
    fit();
    reportSoon();
    openSuggestions();
  });
  input.addEventListener("focus", () => {
    reading = false;
    openSuggestions();
  });
  input.addEventListener("click", openSuggestions);
  input.addEventListener("blur", () => {
    if (!reading) closeSuggestions();
  });
  // Keeps focus in the input when the list (an option, or its scroll bar) is pressed, so it stays open.
  // A note or the tip is text to select and copy instead: the press goes through, and the list stays
  // open without the focus until something outside the search is pressed.
  list.addEventListener("mousedown", (event) => {
    if (event.target instanceof Element && event.target.closest(".search-note, .search-tip")) reading = true;
    else event.preventDefault();
  });
  document.addEventListener("mousedown", (event) => {
    if (!reading || (event.target instanceof Node && form.contains(event.target))) return;
    reading = false;
    closeSuggestions();
  });
  input.addEventListener("keyup", (event) => {
    // The caret may have moved to another term.
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) && !list.hidden) openSuggestions();
  });
  input.addEventListener("keydown", (event) => {
    const open = !list.hidden;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openSuggestions();
        return;
      }
      const count = suggestions.length;
      if (count === 0) return;
      highlight(event.key === "ArrowDown" ? (active + 1) % count : active <= 0 ? count - 1 : active - 1);
    } else if (event.key === "Enter") {
      // A text area would break the line; Enter picks the suggestion, or applies the search as in an input.
      event.preventDefault();
      if (open && active >= 0) choose(active);
      else form.requestSubmit();
    } else if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        closeSuggestions();
      } else if (input.value) {
        event.preventDefault();
        input.value = "";
        fit();
        report();
      }
    }
  });
  // The figures follow the typing, so submitting (pressing Enter) applies it at once and puts the keyboard away.
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    closeSuggestions();
    report();
    input.blur();
  });

  // The width decides where the search wraps.
  window.addEventListener("resize", fit);

  return {
    setIndex(next, database) {
      index = next;
      db = database;
    },
    setQuery(query) {
      window.clearTimeout(timer);
      input.value = query;
      fit();
    },
    setNotes(next, manuscript) {
      notes = next;
      input.placeholder = manuscript ? MANUSCRIPT_PLACEHOLDER : PLACEHOLDER;
      if (!list.hidden) openSuggestions();
    },
  };
}
