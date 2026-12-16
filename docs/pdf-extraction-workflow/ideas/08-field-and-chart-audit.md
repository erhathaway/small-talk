# Field and chart audit

**Use one primary PDF page with separate chart fields for the next trial.** Keep neighboring text available for uncertain continuations. The layout run located every reviewed text cell and verified 178 of 191 printed occurrences (93.2%). The strict gate requires all 191. Thirteen remain unresolved.

## Results

Each full run used one high-reasoning Luna call per page across the same eight synthetic Labcorp reports. Primary and overlap are offline replays of the [completeness study](07-completeness.md). Layout changes both the prompt and schema. These are single runs on development fixtures.

| Check                                                          | Primary | Neighbor text |  Layout |
| -------------------------------------------------------------- | ------: | ------------: | ------: |
| Name and exact value before separating chart subtitles         | 190/191 |       188/191 | 190/191 |
| Name and exact value after separation                          | 191/191 |       191/191 | 191/191 |
| Correct text cell IDs                                          | 191/191 |       179/191 | 191/191 |
| Verified rows                                                  | 175/191 |       168/191 | 178/191 |
| Chart axes with matching ticks and scale                       |   20/20 |         10/20 |   20/20 |
| Categorical charts with matching labels, intervals and outline |     4/4 |           4/4 |     4/4 |
| Full passage matches after whitespace cleanup                  |   67/72 |         70/72 |   67/72 |
| Passage matches with native separators restored                |   70/72 |         70/72 |   72/72 |

All runs matched ten historical name/value/date entries, 128 metadata fields and 54 short note markers. The longer passage checks caught a missing previous-result disclaimer on 123638 page 2 in both earlier runs. In layout, five passages used hyphens where the PDF text layer used minus characters. Preserve the source text. Never change a leading sign, decimal, result or comparator.

The layout run cost $0.04227. Six exploratory calls cost another $0.01319. The first layout prompt put percentile markers into bands and constructed intervals from separate axis ticks. The revised prompt requires a printed interval and reserves scale for a numeric chart domain. All 191 layout responses matched the reviewed extra fields, including expected absences. Fifteen same-page table symbols were added to the reference after inspecting discrepancies against the rendered PDFs. This comparison includes those corrections and is not a held-out accuracy estimate.

## What counts as evidence

The [original 102 rows](06-evidence-and-consensus.md) and [89 additional rows](../../../fixtures/labcorp/expected/additional-rows.json) cover the [page inventory](../../../fixtures/labcorp/coverage.ts). Count repeated recaps and panels separately. The model never sees expected answers. Match a candidate against native text and geometry before comparing its fields and item IDs with the reference.

- **Tables.** Preserve name, result, flag, unit and interval, including explicit absences. A repeated name and value needs distinct panel evidence. Neighbor text lost panel distinctions on 123638 pages 1 and 10. For an explicit continuation, reuse column positions only when the preceding page has the same specimen and aligned panel title. Keep all cited values on the primary page.
- **Charts.** Keep the LP-IR scale `0-100` separate from units and intervals. Retain axis ticks independently. Compare the native labels and intervals of every categorical band. Check the colored outline against the original pixels before accepting the selected band. Two colored edges must surround exactly one interval. The earlier runs lack explicit band outputs even when their source geometry is recoverable.
- **Visual conflicts.** On 123638 pages 4, 5, 9 and 10 the text layer emits `nmoI/L` or split `μ` and `moI/L`. The reviewed readings and model use `nmol/L` or `μmol/L`. Keep all 12 unresolved. A global I-to-l substitution could corrupt other units. On 322000 page 6, the potassium interval and unit share a fragment. Cite their separate character spans. The checkmark and legend are visual only. The model matched the reviewed meaning, but the text matcher cannot verify the symbol. Keep that row unresolved as well.
- **Notes.** Compare [72 inclusive source spans](../../../fixtures/labcorp/passages.ts) against individual notes, preserving case, punctuation and wording. Keep the raw comparison separate from source restoration. These checks do not cover every sentence, note ownership or document-wide ordering.

The table symbol references use [reviewed coordinates and legend IDs](../../../fixtures/labcorp/icons.ts). They supplement printed flags. Layout agreement measures agreement with the fixture. It provides no independent proof of icon recognition. The [visual review trial](09-visual-review.md) compares an independent page image reading with those 13 disputed fields.

## Replay

Run the offline tests from the repository root with `bun test`. The following command makes 32 paid Gateway calls using the root environment. Substitute `123638 layout 2 4 5 9 10` for `--all layout` to narrow the trial.

```sh
bun run experiment:check-pdf-completeness labcorp --all layout
```

Use the printed run ID and matching scope for offline scoring.

```sh
bun run experiment:score-pdf-completeness labcorp --all <run-id>
bun run experiment:score-pdf-completeness labcorp 123638 <run-id> 2 4 5 9 10
```

Read the raw page files and coverage JSON under `outputs/check-pdf-completeness/labcorp/<id>/<run-id>/`. Missing responses, unresolved rows, mismatched layout fields and missing passages cause a nonzero exit. The local runs above used `2026-12-16T05-08-00.685Z`, `2026-12-16T05-09-28.829Z` and `2026-12-16T05-21-00.658Z` respectively.
