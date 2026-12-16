# Visual review of disputed fields

Use one image review per affected page. A second reading agreed with all 13 disputed fields in the [field and chart audit](08-field-and-chart-audit.md) after accounting for two Unicode representations of the micro symbol. Keep the 178 text and geometry checks separate from the 13 visual agreements. Both models can share an error.

## Method

1. Group unresolved fields by physical page. Render the entire primary page as a clean PNG with PDF.js, including legends and neighboring rows. Omit overlays, adjacent pages, native text and prior answers.
2. Ask the review model for the exact current value and disputed field. Identify a repeated label by its top-to-bottom occurrence. Keep absent, ambiguous or unreadable fields unresolved.
3. Compare the row, exact value and reading with the original extraction. Preserve both strings. Allow only a leading micro sign (`µ`, U+00B5) and Greek small mu (`μ`, U+03BC) to compare equally in a unit. Record this separately from an exact match.
4. Stop after one attempt. A disagreement, missing response, duplicate or uncertain reading stays unresolved. Keep the raw PDF evidence and the review result together for inspection.

The fixture trial uses [fixed targets](../../../fixtures/labcorp/visual-targets.ts) from the earlier layout run. The model receives only the page and target labels, occurrence numbers and field names. The offline scorer checks the original panel where available and compares both readings against the reviewed fixture. The trial uses one Luna response per page. It does not exercise three-model consensus.

## Automatic selection

The layout audit selects a unit when a chart row can be located and its native unit disagrees with the model. It selects an icon meaning when the model reports one with no matching text fragment on that page. Count occurrences in printed order, including rows that need no review. Send only the label, occurrence and field with the image.

Offline replay of all 32 pages selected the same 13 fields on five pages as the fixed trial. The other 27 pages required no image request. The saved responses reproduced nine exact matches and four micro-symbol matches with no additional calls. This checks routing on the development examples. The original audit still reports 178 verified rows and 13 visual agreements are tracked separately.

## Measurements

Five concurrent GPT-6.3 Astra calls used high reasoning through Vercel AI Gateway. Elapsed times cover each model request, excluding local rendering.

| Sample | Page | Fields | Exact | Micro symbol | Seconds |      USD |
| ------ | ---: | -----: | ----: | -----------: | ------: | -------: |
| 123638 |    4 |      1 |     1 |            0 |   3.189 | 0.017624 |
| 123638 |    5 |      5 |     3 |            2 |   4.830 | 0.024554 |
| 123638 |    9 |      1 |     1 |            0 |   3.859 | 0.018424 |
| 123638 |   10 |      5 |     3 |            2 |   4.730 | 0.024714 |
| 322000 |    6 |      1 |     1 |            0 |   3.338 | 0.017834 |

All 13 current values matched exactly. Eight units and the potassium legend `WITHIN GOAL` matched exactly. Four units used `µmol/L` where the earlier extraction and references used `μmol/L`. The rendered image cannot establish which Unicode character was encoded. Preserve the PDF text layer's conflicting glyphs alongside the visual reading.

The five calls cost $0.10315 with a median latency of 3.859 seconds. The original 32-page Luna layout trial cost $0.04227. Reserve image review for disputed fields. These five pages contain known disagreements, with no held-out examples of confidently wrong readings. Keep the strict audit unchanged.

## Reproduce

Set `AI_GATEWAY_API_KEY` in the root `.env.local`. The optional `AI_MODEL_VISUAL_REVIEW` defaults to `openai/gpt-6.3-astra`. Start with a complete [layout run](08-field-and-chart-audit.md#replay). Scoring writes the selection to each full report’s `coverage.json` and returns a nonzero status for unresolved rows. Check the reported page and field counts before starting the paid review. Missing, partial or stale audits must be regenerated.

```sh
bun run experiment:score-pdf-completeness labcorp --all <layout-run-id>
bun run experiment:review-pdf-images labcorp --all <layout-run-id>
bun run experiment:score-pdf-images labcorp --all <image-run-id> <layout-run-id> --auto
```

Only the middle command makes paid calls, one per selected page. Skip it to replay compatible saved image readings. The scorer checks the page, source hash and targets. A missing fixture reference stays unresolved.

To reproduce the fixed trial, omit the layout ID from the paid command and omit `--auto` from scoring.

```sh
bun run experiment:review-pdf-images labcorp --all
bun run experiment:score-pdf-images labcorp --all <image-run-id> <layout-run-id>
```

Use the printed run ID and a [layout run](08-field-and-chart-audit.md#replay) for the same fixtures. Replace `--all` with `123638` or `322000` to narrow both commands. The measured runs were `2026-12-16T05-35-31.200Z` and `2026-12-16T05-21-00.658Z` respectively. Images, raw readings and comparisons stay under `outputs/review-pdf-images/labcorp/<id>/<image-run-id>/`. Local runs are gitignored.
