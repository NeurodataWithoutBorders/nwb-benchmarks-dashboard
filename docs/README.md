# Live Testing

## Live test injections

| URL                    | What it should look like                                                                          | Try it                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `?test&mock_data`      | The dashboard on a synthesized bundle: one fake machine, two fake environments, every figure full | [Open](https://nwb.org/nwb-benchmarks-dashboard/?test&mock_data)      |
| `?test&freeze_loading` | The loading card held part-way through a download (793 KB of 1.9 MB)                              | [Open](https://nwb.org/nwb-benchmarks-dashboard/?test&freeze_loading) |
| `?test&load_error`     | The loading card after a failed download, with its retry button                                   | [Open](https://nwb.org/nwb-benchmarks-dashboard/?test&load_error)     |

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
The keys are the run metadata (`machine:`, `os:`, `cpu:`, `environment:`, `python:`, one per package of interest such as `pynwb:`, listed together in one row, and `format:`), plus `date:` (`date:2025-11`, or a range such as `date:>=2025-11-01`) and `exclusions:off`, which keeps the curated outlier samples.
A value matches a facet's label anywhere in it, or the start of its ID, and values with spaces are quoted.
Versions (`python:`, the packages and `format:`) also take a comparison, as in `pynwb:>=3.1.3` or `lindi:<0.4.6`.
Different keys must all match, and a key is given once, any of several values joined by commas (`machine:a,b`); a second term of it is ignored, except `date:`, which may be repeated to bound a range.
The suggestions offer only values that still find records alongside the rest of the search, and no key the search gives already.
Free text has to appear in one of a record's values.
`commit:` (the benchmark suite's commit) works too, but is not suggested, since `date:` is the way to pick results by time.
The suggestions explain what the search could not use, with examples drawn from the data.
The language is `src/lib/search.ts`; the search is kept in the URL as `?q=`.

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

## The manuscript view

`?manuscript`, which the header's document button toggles, is not a test injection but a view for people: it draws each figure from the selection nwb-benchmarks' `generate_figures` draws the manuscript's version from (`MANUSCRIPT_SELECTIONS` and `MANUSCRIPT_FIGURE_SELECTIONS` in `src/lib/filters.ts`), and letters the panels as the manuscript does.
The method rankings and network traffic take the LBNL Mac's results since 2025-11-01 in the 2026-10-07 environment, and the comparison across versions and the incremental slicing figure take the same machine's results in all the dated environments.
Typing a search leaves the view.

## The comparison across versions

Its slicing panels take the largest slice only, as the method rankings do and as `generate_figures` has since nwb-benchmarks [#231](https://github.com/NeurodataWithoutBorders/nwb-benchmarks/pull/231).
Its Changes view is that pull request's `performance_over_<benchmark>_changes.csv`: each method's runtime and network traffic from one group to the next, the largest fold changes first and runtimes both under 10 ms (reads served from cache) last.
It compares whichever groups the figure plots, so it follows the "Compare by" setting rather than only the dated environments.

## Parity with the Python figures

The figures port nwb-benchmarks' Python figure code (`src/nwb_benchmarks/database/_processing.py` and `_visualization.py`), and `tests/unit/parity.test.ts` checks the port number by number against that code.
Its inputs are `tests/fixtures/parity-bundle.json.gz`, a small slice of the published results bundle, and `tests/fixtures/parity-expected.json`, what the Python code computed from that slice.

Both are written by `tests/parity/generate_expected.py`, which runs the Python code itself; rerun it whenever the analysis in nwb-benchmarks changes:

```bash
python -I tests/parity/generate_expected.py --bundle path/to/bundle.json.gz --nwb-benchmarks path/to/nwb-benchmarks
```

The app itself never runs Python.
The curation it shares with the Python code (the paper's machine IDs, environment dates and equivalent environments, and the excluded samples) lives in `src/lib/curation.ts` and has to be kept in step by hand.
