# Fixtures

- Use public Labcorp sample reports or synthetic examples only. Never add client uploads.
- Keep reviewed test IDs, descriptive names, and SHA-256 hashes in `labcorp/samples.ts`. Inspect the PDF before adding or changing a hash. Commit authorized sample PDFs and their hashes together. Stage each reviewed PDF explicitly. Keep all other downloads local.
- Store manually checked observations in `labcorp/expected/` under the PDF basename. Use one-based PDF page numbers and preserve printed strings, flags, and comparators. Label partial coverage.
- A single sample PDF may combine unrelated cases. Keep cases separate even when their collection dates match.
- In partial row checks, `cells` lists page-local PDF.js item indices for name, value, flag, unit, and reference interval in order. Use null for an absent field. Review IDs against the rendered page after parser changes.
- Maintain one inventory entry per physical page in `labcorp/coverage.ts`, including empty pages, repeated measurements and historical chart points. Keep presence checks separate from exact cell checks.
- List original input comparison files in `labcorp/references.ts` for the inspector, tests and scorers. Keep those rows separate from `expected/additional-rows.json`. Together they must cover the page inventory exactly once. Record chart ticks, scales, bands and visual highlights separately. Use `icons.ts` for table symbols with same-page legends and `passages.ts` for inclusive native text spans.
- Keep visual review targets in `labcorp/visual-targets.ts` free of expected answers. Number repeated labels from the top of the physical page starting at one.
