# Three-slot page consensus

Three Luna calls produced the same verified row count as each single call. All three agreed on every current result value and all three still needed the same five pages of visual review. Use one slot for routine fixture development and keep three available for checking disagreement. Test a different model or unseen layouts before drawing a broader conclusion about accuracy.

## Results

Eight synthetic Labcorp PDFs, 32 physical pages, 96 distinct high-reasoning GPT-6 Luna responses. All three slots received the same one-page PDF and layout prompt independently. Three pages ran concurrently, with up to nine requests in flight.

| Measure                                                 |   Slot 1 |   Slot 2 |   Slot 3 | Consensus |
| ------------------------------------------------------- | -------: | -------: | -------: | --------: |
| Printed current results after label resolution          |      191 |      191 |      191 |       191 |
| Correct text cell locations                             |      191 |      191 |      191 |       191 |
| Rows passing strict verification                        |      178 |      178 |      178 |       178 |
| Fields selected for image review                        |       13 |       13 |       13 |        13 |
| Historical points matched                               |       10 |       10 |       10 |        10 |
| Metadata checks passed                                  |      128 |      128 |      128 |       128 |
| Reviewed passages in output after separator restoration |       72 |       72 |       72 |        66 |
| Median page request time in seconds                     |     9.31 |     8.63 |     8.52 |      9.84 |
| Gateway cost in USD                                     | 0.027424 | 0.027643 | 0.025808 |  0.080875 |

Consensus latency uses the longest of the three simultaneous requests on each page. It excludes queueing, rendering, scoring and image review. The Gateway reported cached input tokens. Comparing with slot 1 in this run gives 2.95 times the cost and about 0.54 seconds more median latency per page. A standalone run can have different cache and latency behavior.

The [saved Astra readings](09-visual-review.md) matched the same page targets, values and fields. Nine matched exactly and four differed only in the leading micro symbol. This replay incurred no further charges. Retain the visual agreements separately from the strict 178/191 score.

## How votes work

Only distinct responses from slots 1, 2 and 3 for the same PDF hash and primary page qualify. Match labels after source-supported subtitle separation. A repeated label needs a panel. A slot with two indistinguishable candidates abstains. Keep each original response, the supporting and abstaining slots for each field, and all unresolved issues.

Compare presence and nine fields per occurrence, plus four page metadata fields. Bands are compared as a complete ordered list. A missing row abstains on its fields. An explicit null votes for absence. Require two matching votes to produce a candidate. Withhold incomplete rows and keep their field votes for inspection. Exact historical tuples require support in two slots, counting repeated occurrences independently.

Of 2,038 comparisons, 2,025 were unanimous and 13 split two to one. Twelve splits concerned separator characters or spacing in labels, identifiers and intervals. One concerned the extent of a panel heading. No vote lacked a majority. The 13 split votes and the 13 fields requiring image review are separate sets. Agreement alone cannot verify evidence.

## Why whole-note voting loses text

Requiring two identical heading and text pairs kept 89 of 177 distinct note occurrences. It lost three short markers and six complete passages from 322000 pages 2 and 6. All three responses contained the six passages, but grouped the text differently. Keep the original note variants and their slot IDs. Treat the whole-note majority output as an experiment with known omissions.

Scoring each of the 72 reviewed PDF passages inside each response separately found exact majority support for 68. All 72 had support from every slot after restoring native separators. These checks use manually selected source spans for grading. They do not locate arbitrary narrative boundaries in unseen reports.

## Replay

Set the Gateway key in the root `.env.local`. Each of `AI_MODEL_EXTRACTION_1`, `AI_MODEL_EXTRACTION_2` and `AI_MODEL_EXTRACTION_3` defaults to `openai/gpt-6-luna`. The first command below makes 96 paid calls. For a three-call trial, substitute `labcorp 322000 consensus 2`.

```sh
bun run experiment:check-pdf-completeness labcorp --all consensus
```

Use the printed run ID to score offline. The measured run used `2026-12-16T05-47-27.785Z`. With a single fixture, append the same physical page numbers after the scoring option.

```sh
bun run experiment:score-pdf-completeness labcorp --all <run-id> --slot=1
bun run experiment:score-pdf-completeness labcorp --all <run-id> --slot=2
bun run experiment:score-pdf-completeness labcorp --all <run-id> --slot=3
bun run experiment:score-pdf-completeness labcorp --all <run-id> --consensus
```

The strict scorer exits nonzero for the unresolved visual fields and any missing passages. Inspect `outputs/check-pdf-completeness/labcorp/<id>/<run-id>/`. Each slot has its own files under `slots/<n>/`. Consensus writes page JSON and the coverage report in the run directory. Use the consensus run ID as the layout ID for [automatic image review](09-visual-review.md#reproduce). A visual response never counts as a fourth vote.
