// The page's address, where the search (filters.ts), the page (pages.ts) and the Backend / PyNWB switch
// (families.ts) each keep a param of their own beside the others'.

/** Params as an address holds them, with their `?`, or nothing where there are none. A param without a value
 * stays bare, as in `?test`. */
export function writeParams(params: URLSearchParams): string {
  const text = params.toString().replace(/=(?=&|$)/g, "");
  return text ? `?${text}` : "";
}
