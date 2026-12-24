// The page's address as the pages' controls use it: they show what it holds, and keep what a reader chooses in it.

export interface Address {
  /** The params it holds, as `location.search` has them. */
  search: () => string;
  /** Puts these params in place of the ones it holds, and in the links to the other pages. A `step` is an entry
   * of its own in the browser's history, which Back leaves for the one before. */
  write: (search: string, options?: { step?: boolean }) => void;
}
