# Experiment 1 — How much page context helps?

**Hypothesis.** One preceding and one following page help interpret continued tables and footnotes without duplicating observations. Test whether the extra input improves real rows enough to justify the cost.

See the [32-page comparison](07-completeness.md) for measured coverage, context leakage and the single-page recommendation.

## Compare four inputs

For a six-page PDF, these are the pages sent to each model. Brackets mark the page that owns the output.

| Primary page | Page alone | Two-page window | Previous and next | Whole document |
|---|---|---|---|---|
| 1 | [1] | [1] 2 | [1] 2 | 1–6 |
| 2 | [2] | [2] 3 | 1 [2] 3 | 1–6 |
| 3 | [3] | [3] 4 | 2 [3] 4 | 1–6 |
| 4 | [4] | [4] 5 | 3 [4] 5 | 1–6 |
| 5 | [5] | [5] 6 | 4 [5] 6 | 1–6 |
| 6 | [6] | [6] | 5 [6] | 1–6 |

Whole-document mode sends one request per model for the entire file. The table repeats its coverage to show which rows can be compared. In batch mode, assign several consecutive primary pages to a window and add context outside that range.

For ten pages, page mode takes 30 calls across three slots. With a neighboring page on each side, each slot sees 28 page inputs across ten requests, or 84 page inputs in total. A single-page file needs no extra context.

## Proposed prompt for a window containing pages 2–4

> Extract all content originating on original PDF page 3. Use pages 2 and 4 to resolve continued tables, headings, units, reference intervals, and footnotes. Cite any supporting locations on those pages. Do not emit observations originating on pages 2 or 4. Keep separate reports and specimens distinct.

Pass an explicit mapping from local PDF positions to original page numbers. As a first rule, assign a split observation to the page where its test name begins. Cite the value on the continuation page. If ownership is unclear, record an issue and preserve both candidate locations.

## Small fixture trial

1. Hold the model, reasoning effort, schema, and extraction instructions constant. Start with one Luna slot. Run the [proposed CLI](../01-design.md#2-developer-experience) for each context setting on the same fixture.
2. On Labcorp 322000, check all [36 reviewed rows](../../../fixtures/labcorp/expected/322000-comprehensive-metabolic-panel.json). Pages 1 and 2 have different glucose values on the same collection date. Preserve both, keep each with its own specimen, and check the printed precision of creatinine.
3. On 005009, inspect pages 2–3 for a case boundary. Check that a header from a neighboring case never supplies the patient identity or a reference interval.
4. On 123638, inspect a continued table and a chart manually. Record the row, page, and supporting evidence before comparing outputs.
5. Compare missed rows, duplicates, incorrect specimen links, and verified citations. Note calls and elapsed time. Repeat the smallest promising configuration with all three slots.

Prefer the smallest window that preserves the verified evidence. If a larger window introduces a cross-patient link, investigate that failure before adopting it. Record fixture IDs, settings, and observations here, and keep raw runs in the gitignored output directory.
