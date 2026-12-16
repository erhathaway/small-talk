# Experiment 3 — Select PDF text by ID

**Hypothesis.** A model can identify which parts of a report belong together while code copies the exact printed strings. Returning short references could reduce output tokens and transcription errors. The added input and preprocessing could also make the workflow slower. Measure both.

See the [four-page input comparison](05-input-comparison.md) for measured results and schema recommendations.

## One row, two possible results

Consider a synthetic row with a current and previous result. Extract native PDF text once, give each fragment a stable ID, and keep its original page, bounds, reading order, and exact text locally. Use PDF.js to read text items and their transforms. Build the index before slicing windows so the same fragment keeps its identity in overlapping calls.

For the model, try a compact representation. The following example shows original page 3, with columns aligned by position. Preserve empty cells explicitly so later values cannot shift into an earlier column.

```text
page 3
10:Test    | 11:Current | 12:Flag | 13:Previous | 14:Units  | 15:Reference
16:Glucose | 17:105     | 18:H    | 19:98       | 20:mg/dL  | 21:70–99
```

Ask for ordered fragment IDs for each field. This abbreviated response describes only the row.

```json
{
  "name": [16],
  "value": [17],
  "flag": [18],
  "previousValue": [19],
  "unit": [20],
  "referenceRange": [21]
}
```

Resolve the IDs in code before comparing model outputs. The current result is `105`. Selecting `19` would produce a real string from the correct row but the wrong column. An existence check alone would miss that error.

## Evidence checks

- Constrain references to the document version and pages supplied to the call. Only the primary page owns the observation. Context pages may support it.
- Check row, column heading, collection, and specimen associations. Preserve references to both a value and any heading or footnote that gives it meaning.
- Keep the original fragments even when grouping them for the prompt. Reassemble split comparators, decimals, and units in source order. Reject a partial match that turns `<0.15` into `0.15`. Flag uncertain ordering or merged cells.
- Validate each response with Zod and resolve it into the shared [field contract](../../02-domain-model.md#field-contract). Preserve missing, unreadable, ambiguous, and failed states. A missing text fragment alone cannot establish that the PDF omitted a field.
- Compare resolved text **and** source locations across slots. A shared text extraction error can affect all three calls. Check against the visible PDF and flag discrepancies.

Keep the same document coverage across trials, including notes, historical observations, and charts. If native text cannot represent a region, record the gap and try the visual input. Image-only claims retain their uncertainty. No OCR, biomarker normalization, or interpretation is required for this experiment.

## Small comparison

| Variant | Model input | Model response |
|---|---|---|
| A. Baseline | Original PDF window | Fields with source text and page references |
| B. Text only | Compact positioned fragments | Field references and uncertainty |
| C. Visual context | Same fragments plus rendered pages | Field references and uncertainty, with unsupported regions flagged |

1. Start with one Luna slot at high reasoning. Keep the primary pages, context, requested fields, and model settings fixed. Vary only the input representation and corresponding response instructions.
2. Use [322000 pages 1–2](../../../fixtures/labcorp/expected/322000-comprehensive-metabolic-panel.json) to check both glucose values, the trailing zero in `1.50`, the printed flags, and `>59`. Inspect a dense CBC page from 005009 and a chart from 123638. Manually mark the expected cells before scoring them.
3. Run each variant fresh. Record input, output, and total billed tokens where available, plus wall time from opening the PDF to validated JSON. Include rendering, indexing, retries, and any visual fallback. Record cache hits separately. Use saved responses only to iterate on validation.
4. Count exact matches, incorrect associations, omissions, duplicates, and verified citations separately. Compare complete rows and check whether each citation opens the intended cell. A shorter answer that dropped a row is a failure.
5. Repeat the most promising variant with all three slots. Build the index once per document and reuse it across slots. Include the variant and fragment-index fingerprint in the [replay key](../01-design.md#3-local-output-and-replay).

Prefer the simpler PDF path unless references improve fidelity or reduce end-to-end cost or time without sacrificing coverage. If text alone loses layout, compare the visual variant before deciding. Keep the original PDF available for independent verification in every mode.
