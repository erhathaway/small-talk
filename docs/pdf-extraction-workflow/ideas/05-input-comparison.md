# Four-page PDF input comparison

**Recommendation for the next trial.** Start with direct PDF extraction and independently locate fields in the PDF.js index. Require a unique match in the right row and column before offering a cell citation. Compare ambiguous rows and charts with a rendered image plus references. The [follow-up trial](06-evidence-and-consensus.md) tests automatic matching and a separate visual check on a discrepancy.

## Reproduce

Run `bun install` at the repository root. For fresh paid requests set `AI_GATEWAY_API_KEY` in the root `.env.local`. Slot 1 defaults to `openai/gpt-6-luna`. Use an OpenAI model supporting high reasoning, PDF and image inputs and structured output for this experiment.

```sh
bun run experiment:compare-pdf-inputs labcorp 322000 2
bun run experiment:compare-pdf-inputs labcorp 322000 1
bun run experiment:compare-pdf-inputs labcorp 005009 1
bun run experiment:compare-pdf-inputs labcorp 123638 9
bun run experiment:compare-pdf-inputs labcorp 123638 9 hybrid-repeat
```

Each command makes three fresh concurrent calls. Append `pdf`, `fragments` or `hybrid` to a page number to run just one. The `hybrid-repeat` option runs the same image and index through three independent slots. Set `AI_MODEL_EXTRACTION_1`, `AI_MODEL_EXTRACTION_2` and `AI_MODEL_EXTRACTION_3` to override the models. Unset slots inherit slot 1.

Each run prints its directory under `outputs/compare-pdf-inputs/labcorp/<id>/<run-id>/`. Run `bun run experiment:score-pdf-inputs labcorp 322000 <run-id>` with the corresponding ID and directory name to write `scores.json` offline. The scorer checks the source and index fingerprints. It reports missing or duplicate expected names, exact strings, cell IDs, unused and invalid IDs, and history spans. A page without reviewed rows has zero scored rows.

## Measurements

One high-reasoning Luna request per variant per page, no surrounding pages, no retries. All variants indexed and rendered each page locally for verification. The PDF variant sent a single-page PDF, fragments sent positioned text only, and hybrid sent the same text plus a PNG. The same observation fields were requested, with literal strings for PDF and ordered ID arrays for the others.

| Input     | Exact rows | Exact cell references by row | Input tokens | Output incl. reasoning | Total tokens | Mean elapsed per page | Gateway cost |
| --------- | ---------- | ---------------------------- | -----------: | ---------------------: | -----------: | --------------------: | -----------: |
| PDF       | 10/10      | Page only                    |       15,743 |                 15,722 |       31,465 |                20.2 s |     $0.00983 |
| Fragments | 10/10      | 10/10                        |       10,695 |                 21,101 |       31,796 |                28.5 s |     $0.01189 |
| Hybrid    | 10/10      | 10/10                        |       15,987 |                 20,171 |       36,158 |                28.1 s |     $0.01208 |

Elapsed time includes preparation and schema validation. Offline scoring is separate. Calls overlapped and latency varies. The smaller fragment input coincided with more reasoning tokens (17,466 versus 8,785 for PDF). The three additional hybrid chart calls consumed 33,668 tokens and cost $0.01176. Total reported cost across 15 calls was $0.04556.

The original ten rows in the [expanded fixture set](../../../fixtures/labcorp/expected/) cover glucose on two physical pages, creatinine, eGFR, WBC, RDW, platelets, HDL-C, triglycerides and total cholesterol. Each check compares name, result, flag, unit and interval. The two reference variants also selected the expected source items for those fields. There were no invalid IDs. These checks exclude the disputed LDL-P unit, multi-band ranges, patient details and full-page completeness.

## Schema implications

1. **Field evidence.** Preserve page evidence for every reported fact, including metadata. Require stronger evidence for a precise highlight. The direct PDF trial supplied only page provenance.
2. **Reference-only output.** Keep both representations available. The reference variants made precise citations easy, but neither saved total tokens or elapsed time in this sample.
3. **Merged items.** All four printed historical labels on page 9 combine a value and date. Both reference variants reused each ID for both fields. A narrow deterministic parser recovered all four pairs as half-open character spans. Keep the parent item and leave unfamiliar patterns unresolved.
4. **Visual discrepancies.** Item 73 decodes as `nmoI/L` with a capital I. Direct transcription returned `nmol/L` with a lowercase l. Two of the three hybrid repeats flagged the discrepancy. Preserve both candidates for review. Agreement on an ID cannot settle the glyph.
5. **Metadata.** The fragment-only CBC call omitted the report date. Give identifiers and dates explicit fields and score them independently. Grouped text alone cannot establish demographic accuracy.
6. **History.** Keep points linked to the observation and evidence. Different printed values shared the same date and the variants differed on ordering. Avoid inferring chronology or counting a repeated current point twice.
7. **Panels.** Flat panel links worked for the selected rows. Nested panels remain untested.
8. **Charts.** Preserve printed points, regions, category labels and bands separately. The fragment-only LDL-P result cited one band. The hybrid repeats varied on including category labels. Do not infer values from pixels.
9. **Confidence.** Record agreement and evidence checks independently. Self-reported confidence was not tested.
10. **Coverage.** Of 692 nonblank items, 41 were unused by fragments and 39 by hybrid. Unused items included lab codes and the omitted date. Referencing an item anywhere does not establish correct use. Some chart ticks lacked native IDs.
11. **Separate contracts.** Keep raw model output distinct from resolved fields. A valid ID array can still resolve to the wrong field or an entire merged label. Space joining in the scorer is specific to the selected checks.
12. **Issues.** Retain model warnings alongside deterministic checks for omissions, shared IDs and unresolved evidence. All three repeats reused merged IDs, but only one explicitly flagged that issue.

The runs use three calls to one model for repeatability on one chart. They do not measure cross-model consensus, scan quality or general accuracy across laboratories.
