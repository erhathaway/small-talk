# Evidence matching and three-call agreement

## Acceptance target

Every reviewed row must match the original name, value, flag, unit, reference interval and source cells. Missing, duplicate, ambiguous and uncited rows count against the target. Keep the raw transcription score alongside the resolved score. The [fixture references](../../../fixtures/labcorp/expected/) cover selected rows. A passing score says nothing about unreviewed fields or unseen documents.

## Reference set

The 102 manually reviewed rows cover 11 physical pages across all eight Labcorp fixtures. The reference files use PDF.js text items selected against the rendered pages. A field spanning several items lists them in reading order. The scorer joins these items with a space for this set. No expected answer is included in the prompt or passed to the matcher.

| Fixture | Physical pages | Rows | Examples                                                     |
| ------- | -------------- | ---: | ------------------------------------------------------------ |
| 001453  | 1              |    1 | Split range and separate guidance                            |
| 005009  | 1, 3           |   44 | Repeated units, empty historical columns, different patients |
| 081950  | 1              |    1 | Minus signs in a name and interval                           |
| 120766  | 1              |    1 | Multiple risk bands below a result                           |
| 123638  | 9              |    3 | Stacked unit, value and interval                             |
| 235010  | 1              |    6 | LDL/HDL ratio and nearby risk table                          |
| 303756  | 1, 2           |   10 | Repeated test names across specimens                         |
| 322000  | 1, 2           |   36 | Split names, absent units, precision and comparators         |

## Direct PDF and source matching

Three concurrent high-reasoning Luna calls per page produced 306 row attempts. **301/306 raw transcriptions were exact (98.37%). All 306 resolved to the reviewed fields and cells.** All 102 distinct reviewed rows agreed across slots after resolution. The 33 requests used 225,445 tokens and cost $0.05058. The entire follow-up study used 57 calls and cost $0.10059, including the other trials below and six single-page baseline calls.

The matcher uses the closest table header above a row to separate the current result, flag, previous column, units, interval and lab code. For stacked chart labels it checks the unit above and the interval below a result. It requires one matching location. Repeated labels, unknown layouts and missing evidence may remain unresolved. The geometry rules were developed on these layouts and need validation on held-out reports.

Two vitamin D calls replaced the minus sign in both the name and the interval with a hyphen. All three CRP calls made the same substitution in the name. This is a correlated error despite unanimous agreement. A separate three-call image-plus-fragments trial on the vitamin D page selected the original cells every time.

The resolver allows a hyphen/minus substitution only inside a test name or between numeric endpoints when searching for a match. It returns the native strings, records `source_separator` and retains every original response. Signs on values, decimal precision, comparators, units and flags must match exactly. This rule was added after observing the vitamin D failure. The resolved result is a regression check on known fixtures.

## Reasoning effort

One direct request per setting on 322000 page 2, 005009 page 1 and 123638 page 9. The elapsed times include preparation and schema validation. Concurrent calls and provider caching can affect timings and costs.

| Effort | Raw exact and cited | Tokens | Mean per page | Gateway cost |
| ------ | ------------------: | -----: | ------------: | -----------: |
| Low    |               44/44 | 16,751 |         9.7 s |     $0.00389 |
| Medium |               44/44 | 19,024 |        13.3 s |     $0.00503 |
| High   |               44/44 | 24,152 |        22.3 s |     $0.00622 |

Low effort is worth testing for routine tables. Keep high reasoning as the baseline until comments, chart bands and metadata have independent checks. Low returned 18 observations on the metabolic page while medium and high returned 19. The 18 reviewed rows were identical.

## Page context

One high-reasoning call per setting on 322000 page 2 and 005009 page 3. Both pages border a separate case. All six responses included the primary specimen ID. Metadata associations were inspected separately from row scoring.

| Input                      | Raw exact and cited | Tokens | Gateway cost |
| -------------------------- | ------------------: | -----: | -----------: |
| Primary only               |               39/39 | 15,573 |     $0.00432 |
| Primary and next           |               39/39 | 18,241 |     $0.00475 |
| Previous, primary and next |               39/39 | 24,183 |     $0.00630 |

Use a single page by default for self-contained tables. These examples did not require continuation context. Test genuine split rows before selecting a wider default. Context never contributes votes.

## What remains unresolved

- The three-call comparison groups unique names within a physical page and records field votes. It requires the same resolved fields and cells across three distinct responses. It cannot establish patient identity or resolve repeated names across panels.
- LDL-P and LDL-C on the chart were outside the reviewed set. Calls disagreed on one band versus a full classification table. Keep bands, labels and any highlighted category separate. The [earlier comparison](05-input-comparison.md) also found a native unit discrepancy and merged historical labels.
- Comment headings sometimes appeared as observations. Preserve these and the extra interpretation row for review. The scorer lists unscored names. It cannot measure every false positive, patient field, date, note, history point, panel relationship or omission.
- The reference set and matcher share PDF.js. Independent visual review and a new laboratory are needed to detect shared decoding errors. No OCR, cross-provider comparison or automated visual escalation was tested here.

## Reproduce

After [local setup](../../../README.md#local-setup), set `AI_GATEWAY_API_KEY` in `.env.local`. Each command below makes three paid requests with the default Luna model. Use the page list above to repeat the first command across the full set.

```sh
bun run experiment:compare-pdf-inputs labcorp 322000 2 pdf-repeat
bun run experiment:compare-pdf-inputs labcorp 322000 2 effort
bun run experiment:compare-pdf-inputs labcorp 322000 2 context
bun run experiment:compare-pdf-inputs labcorp 081950 1 hybrid-repeat
```

Use the printed run directory name for offline scoring.

```sh
bun run experiment:score-pdf-inputs labcorp 322000 <run-id> --strict
```

Inspect `scores.json` for raw and resolved strings, source IDs, match method and unscored names. Direct repeats also write `consensus.json`. Strict scoring fails on any unverified reviewed row, invalid fragment ID or page without reference rows. Unscored candidates remain visible separately. Run `bun test` for offline checks against all eight source PDFs and adversarial examples without saved responses.
