# Experiment 4 — PDF libraries

Use [PDF.js](../02-decisions.md#pdf-engine) for both local trials on the committed fixtures. The first two trials require no model calls. OCR stays outside the [initial design](../02-decisions.md#content-and-provenance).

## Local results

Run `bun run fixtures:inspect-pdf-evidence labcorp 322000` or replace the ID with `--all`. The runner verifies the source checksum and writes to `outputs/inspect-pdf-evidence/labcorp/<id>/<run-id>/`. No model calls or credentials are required.

- `pages/002.png` outlines native text in blue and highlights matched reference fields in green. The adjacent JSON records nonblank text items, transforms, viewport bounds and matches. IDs combine the original physical page number and zero-based PDF.js item index. Rebuild the index if the PDF or parser changes.
- `windows/003.pdf` contains original pages 2–4 when available. Page 3 is primary. Each window includes at most one neighbor on each side.
- `run.json` records page mappings, timings, file sizes and comparison results. A mismatch or missing reference row fails the command.

With Bun 1.4.3, PDF.js 6.5.438 and `@napi-rs/canvas` 1.2.1, the eight samples yielded 4,442 nonblank items on 32 pages. Both PDF.js and the pdf-lib 1.17.1 baseline produced 32 overlapping windows. For each engine, all 80 page copies matched the originals in dimensions, rotation, indexed text with positions and rendered pixels at 1.5×.

All four manually checked rows matched in order on the correct baselines. Visual inspection confirmed the highlighted cells on pages 1 and 2. The embedded bold font reported zero ascent and descent. The overlay uses approximate font proportions for those cells and marks their bounds as estimated. Rotated text without a reliable box retains its transform.

PDF.js emitted a TrueType warning on 123638. Some barcode and footer text in 322000 decoded as control characters. A matching render from the same engine cannot prove that it decoded the original correctly. The [expanded checks](06-evidence-and-consensus.md) cover 102 selected rows. Other layouts, scans and the deployment runtime need separate verification.

## 1. PDF.js for native text and highlights

**Question.** Can we recover exact printed strings and highlight their source cells before asking a model to interpret the table?

1. Use [PDF.js](https://mozilla.github.io/pdf.js/api/draft/api.js.html) to render pages 1 and 2 of Labcorp 322000 and read their native text with `getTextContent()`.
2. Keep original text items and their transforms. Map them through the same viewport used to render the page. Group items into candidate fragments without assuming an item is a whole cell.
3. Overlay the candidate bounds on the rendering. Compare the [reviewed metabolic rows](../../../fixtures/labcorp/expected/322000-comprehensive-metabolic-panel.json) with the visible PDF, including the two different glucose results, `1.50`, and `>59`.
4. Inspect repeated units and overlapping text. A correct string highlighted in the wrong row is a failure. Fall back to a row or page citation when tighter bounds are unreliable.

Reuse the resulting index in the [fragment reference experiment](03-fragment-references.md). Measure indexing time once per document and rendering time per page.

## 2. PDF.js for page windows

**Question.** Can we send a small PDF window while retaining the original table layout, text, and page references?

Call [PDF.js extractPages](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib-PDFDocumentProxy.html#extractPages) with `[{ document: null, includePages: [1, 2, 3] }]` to copy physical pages 2–4. The explicit `null` selects the open document. Omitting it fails in PDF.js 6.5.438. Keep an explicit page map alongside the window.

| Window page | Original page | Role              |
| ----------- | ------------- | ----------------- |
| 1           | 2             | Previous context  |
| 2           | 3             | Primary           |
| 3           | 4             | Following context |

Compare each copied page with its original at the same viewport. Check dimensions, rotation, visible content, and native text. Keep original fragment IDs across overlapping windows. Record window size and generation time. A smaller file alone does not establish a token saving.

## 3. Tesseract.js for an optional OCR fallback

**Question.** When native text is absent or unreliable, can OCR recover evidence that a visual model alone cannot locate precisely?

Render each metabolic panel page to an image and withhold the native text from [Tesseract.js](https://github.com/naptha/tesseract.js). Keep the original PDF for comparison. Start with the same four reference rows across the two metabolic panel pages. Check decimal points, comparators, flags, and row alignment. Record worker startup separately from recognition time.

Keep OCR text and coordinates distinct from native text. A model agreeing with OCR may be repeating the same mistake. Preserve ambiguous results and flag discrepancies. Repeat with scanned fixtures before drawing conclusions about scan quality.

## How to compare

Keep trial artifacts under the [scoped run directory](../01-design.md#3-local-output-and-replay). A rendered page, a fragment list, and a short note on incorrect or missing fields are enough. Record library versions and any worker, font, or canvas dependencies needed in Bun. If deployment packaging fails, evaluate [unpdf](https://github.com/unjs/unpdf) as a serverless PDF.js distribution. If page copying loses content on a new fixture, compare [LibPDF](https://github.com/LibPDF-js/core) on that case.

For an end-to-end comparison, hold the page window, model, and reasoning effort fixed. Compare total tokens, elapsed time including preprocessing, and correctly cited fields against direct PDF input. Reject any apparent speedup caused by dropping rows.
