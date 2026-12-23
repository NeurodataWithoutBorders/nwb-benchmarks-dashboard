// The line of text a page or a figure card shows when it has something to say, such as why it is empty.

/** Shows a note's text, or hides the note where there is none. */
export function setNote(note: HTMLElement, text: string | null): void {
  note.hidden = text === null;
  note.textContent = text ?? "";
}
