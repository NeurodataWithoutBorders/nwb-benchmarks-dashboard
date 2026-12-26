// The page's address, where the search (filters.ts), the page (pages.ts), the Backend / PyNWB switch
// (families.ts), the figure cards (figureParams.ts) and the comparison of environments (environmentDetails.ts)
// each keep params of their own beside the others'.

/** Params as an address holds them, with their `?`, or nothing where there are none. A param without a value
 * stays bare, as in `?test`. */
export function writeParams(params: URLSearchParams): string {
  const text = params.toString().replace(/=(?=&|$)/g, "");
  return text ? `?${text}` : "";
}

/** Writes one param into a copy of `search`, or takes it out where its value is null, keeping every other. */
export function withParam(name: string, value: string | null, search: string): string {
  const params = new URLSearchParams(search);
  if (value === null) params.delete(name);
  else params.set(name, value);
  return writeParams(params);
}
