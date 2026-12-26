# Live Testing

## Live test injections

| URL                    | What it should look like                                                                                          | Try it                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `?test&mock_data`      | The dashboard on a synthesized bundle: one fake machine, two fake environments, three outliers, every figure full | [Open](https://nwb.org/nwb-benchmarks-dashboard/?test&mock_data)      |
| `?test&freeze_loading` | The loading card held part-way through a download (793 KB of 1.9 MB)                                              | [Open](https://nwb.org/nwb-benchmarks-dashboard/?test&freeze_loading) |
| `?test&load_error`     | The loading card after a failed download, with its retry button                                                   | [Open](https://nwb.org/nwb-benchmarks-dashboard/?test&load_error)     |

`?test` alone (without one of the above) is a no-op that never changes anything by itself.

Every fake is obviously fake (the mock machine is `TestInjectionMachine`, its environments are `test-a-environment` and `test-b-environment`, its URLs are under `test-injection.invalid`, and the injected error says it is one) so it is never mistaken for real data.
Nothing is written to `localStorage`, and none of them reads or replaces the results kept from an earlier visit, so all of the above are safe to try at any time.

`mock_data` builds its bundle in `src/lib/mockBundle.ts` from fixed formulas and a seeded generator and hands it to the same reading, filtering and drawing code the published bundle goes through, at the one point main.ts would otherwise have fetched it.
The Chromatic dashboard snapshots use it to capture every figure deterministically.
A search in the URL combines with it (`?test&mock_data&q=machine:nobody` shows every card's empty state).

Add a row here for every injection the app grows, and read the `visual-snapshots` skill under `.claude/skills/` before adding one.

## The search

The search box grows to fit a long search, wrapping it onto more lines.
It takes free text and `key:value` filters, after the record search on [CodyCBakerPhD/website](https://github.com/CodyCBakerPhD/website), and suggests keys and values as you type.
The keys are the run metadata (`machine:`, `os:`, `cpu:`, `environment:`, `python:`, one per package of interest such as `pynwb:`, listed together in one row, and `format:`), plus `date:` (`date:2025-11`, or a range such as `date:2025-11-01..2026-11-10` or `date:>=2025-11-01`) and `exclusions:off`, which keeps the curated outlier samples, as the button at the end of the results' switch does.
A value matches a facet's label anywhere in it, or the start of its ID, and values with spaces are quoted.
Versions (`python:`, the packages and `format:`) also take a comparison, as in `pynwb:>=3.1.3` or `lindi:<0.4.6`.
Different keys must all match, and a key is given once, any of several values joined by commas (`machine:a,b`) and a range of dates in one `date:` term; a second term of it is ignored.
The suggestions offer only values that still find records alongside the rest of the search, and no key the search gives already.
Free text has to appear in one of a record's values.
`commit:` (the benchmark suite's commit) works too, but is not suggested, since `date:` is the way to pick results by time.
The suggestions explain what the search could not use, with examples drawn from the data.
The language is `src/lib/search.ts`; the search is kept in the URL as `?q=`.

## Software environments

An environment file is named by a hash of its contents, so the same packages can turn up under several IDs, as when the file gained its `runtime` section.
Only files whose package lists are identical, every version and build alike, count as one software environment, under the paper's dated ID where one of them is dated.
Any other difference, even in a package the benchmarks never call, might change a result, so it makes another software environment; a measure of how alike two environments are is [#26](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/issues/26).
The primary packages (`PACKAGES_OF_INTEREST` in `src/lib/curation.ts`, the libraries the benchmarks call directly and those they call through) are the ones the page's table shows and its comparison lists first.
A software environment is named by a date: the paper's, where it holds a dated environment, else the day it first ran, with ` (2)` and on for others that first ran the same day.
`environment:` finds one by its name or by the start of any of its files' IDs; `src/lib/environments.ts` holds the rule.
The Software environments page (`?view=environments`, after dandi-compute-page's `?view=` pages) lists the environments a search selects, one row each with their Python and primary package versions, and compares the full package lists of any two (`src/lib/environmentDetails.ts`).

## Machines

A machine file is named by a hash of everything nwb-benchmarks records about the machine, so one computer turns up under several IDs: re-hashed when ASV's machine name or platform string changed, or when macOS's dynamically allocated swap did.
The dashboard counts each ID as a machine, as nwb-benchmarks does, until that data model changes upstream (NeurodataWithoutBorders/nwb-benchmarks#229).
The Machines page (`?view=machines`) lists the machines a search selects, one row each with what its machine file records; those with the same system, architecture, CPU, core count and memory sit together, and a value that differs from the machine above in the same set is marked (`src/lib/machineDetails.ts`).
The header's Machines and Environments counts open these two pages, keeping the search; its Records count still opens the records on GitHub.

## Sorting the tables

A click on a column's heading sorts any table by it, ascending; a second click sorts descending, and a third gives back the table's own order, which no column holds (the machines by their hardware, the changes across versions by their size).
Numbers sort by size and text by letter, with the digits in it as numbers, so version 3.9 comes before 3.13.
Empty cells come last either way, and rows that tie keep the table's own order (`src/lib/tableSort.ts`).
The comparison of two environments sorts its primary and other packages apart, and its versions by the From environment's.
The marks on values that changed from the row before are left out of a sorted table, where another row comes before.
A table stays sorted while the search and settings change, until the page is loaded again; its TSV download keeps the table's own order.

## Older results formats

The dashboard reads every record in the bundle, including those written before format 3.0.0, which `generate_figures` leaves out.
Those name the machine and environment by hash (or not at all, leaving them to the file's name), and record each test case as a tuple of positional parameters (URL, NWB object, slice range) with no case name.
Their modality comes from a named case on the same file elsewhere in the bundle, or else from the NWB object's type, and their slice sizes are ranked apart from the current suite's so they do not renumber its slices.
Their benchmarks carry the method names of their day, so they appear in the figures that plot every method present (the slicing traffic panels) and in every table, but not in the rankings or the comparison across versions, which plot the current suite's methods as `generate_figures` does.

## Keeping the results between visits

The page keeps the last results bundle it downloaded in the browser's Cache Storage (`src/lib/bundleCache.ts`), so a return visit draws the dashboard at once and then checks for newer results.
raw.githubusercontent.com sends the bundle with an `ETag`, but neither exposes it to scripts nor answers the preflight a script's own `If-None-Match` would need.
The check is therefore the browser's: a `no-cache` fetch revalidates its own HTTP-cached copy against the `ETag`, so an unchanged bundle costs a `304` with no body, and the bytes that come back are compared with the kept copy's SHA-256.
Only new bytes are read and drawn again; if the check fails, the summary says which day's results it shows.
The refresh button always downloads anew.
To start from nothing, clear the site's data in the browser.

## The manuscript's search

The header's document button sets the search that selects what nwb-benchmarks' `generate_figures` draws the manuscript's figures from (`MANUSCRIPT_QUERY` in `src/lib/search.ts`): the LBNL Mac's results from 2025-11-01 to 2026-11-10 in the 2026-10-07 environment.
The end date is the manuscript's last day of results, which `generate_figures` does not set, so later runs leave the search's figures as they are.
While the search selects exactly that, however it is written, the button shows as on and the panels are lettered as the manuscript letters them.
A click while the results are still downloading is kept in the address, and the page opens with it.
The comparison across versions and the incremental slicing figure take the same search across all the dated environments, by the "Environments" choice in their figure settings: the paper's dated ones (the default, in place of whichever environment the search names) or as searched.
Where a search holds none of the dated environments, those two figures draw the search's own and say so.
While it is on, `manuscript=true` leads the URL and the Backend / PyNWB switch is hidden, since the manuscript shows every panel.
A URL with `?manuscript=true`, or the bare `?manuscript` of older links, sets the search.
