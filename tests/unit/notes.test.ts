// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { setNote } from "../../src/ui/notes";

describe("setNote", () => {
  it("shows a note's text, and hides the note again without one", () => {
    const note = document.createElement("p");
    note.hidden = true;
    setNote(note, "No records match the search.");
    expect(note.hidden).toBe(false);
    expect(note.textContent).toBe("No records match the search.");
    setNote(note, null);
    expect(note.hidden).toBe(true);
    expect(note.textContent).toBe("");
  });
});
