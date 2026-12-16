# Document reconciliation

The offline runner assembles [page consensus](10-page-consensus.md) into [versioned documents](../05-extraction-schema.md). It reads the original PDF again for evidence. It uses no Gateway key or model calls.

> [!WARNING]
> **Major limitation.** The inventory includes [unassigned pages](../03-limitations.md#unassigned-pages). In sample `322000`, page 6 contributes two results to the inventory that are absent from the structured reports.

## Replay

Run the [three-slot trial](10-page-consensus.md#replay) and its offline `--consensus` scorer for all pages first. The scorer writes page candidates even when the strict audit reports unresolved fields. Reconciliation requires one candidate per physical page and the matching PDF checksum. Local output files are gitignored.

```sh
bun run experiment:reconcile-pdf-reports labcorp --all <consensus-run-id>
bun run experiment:reconcile-pdf-reports labcorp 322000 <consensus-run-id>
```

The fixture ID is the local document ID. The fixture replay uses extraction version 1, scoped by run directory. Under `outputs/reconcile-pdf-reports/labcorp/<id>/<run-id>/`:

- `document.json` contains the validated reports with their collections, panels, observations, notes and citations.
- `review.json` contains page membership, possible repeat links, model issues, unmatched note variants, unassigned pages and fixture checks. Keep this material developer-only.

A failed source check, missing candidate, invalid document, missing or extra observation, or missing reviewed passage fails the command. An isolated page can pass the inventory check while remaining outside the application document. Use `bun test` to check report boundaries from a fresh clone.

## Joining pages

- Compare adjacent pages in physical order. Require a matching printed specimen identifier and birth date. Check the collection and report dates when supplied. A conflict starts a separate group. Never merge by date alone.
- A numeric accession on an appendix can link to the immediately preceding specimen when its digits match exactly after removing specimen separators and the birth dates agree. Keep the original strings. Never interpret a date of service as a collection date.
- Keep uncertain pages in review. A report group is a statement about document structure. It does not authorize assigning the report to a client's record.
- Preserve page-local panels. Borrow column positions from the preceding page only for a checked continuation. Cite actual cells on the page that owns the result. Keep unresolved glyphs and icon readings unverified.
- Keep every printed observation. Mark later chart or summary repetitions as recaps when labels and values agree and known units do not conflict. Record possible links separately. Avoid guessing equivalent biomarker names. Different presentations of the same result can remain unlinked.
- Keep historical points with their own printed dates. Share a collection when the date cell is shared on a history row. Separate chart points retain distinct citations even on the same date. Never copy current units or intervals into historical results.
- Accept a note passage when at least two readings contain it and the corresponding native fragment span is unique. Check the heading, body and longer list lines separately. Preserve the source spelling. Keep unmatched or partial variants for inspection.

## Results

Run `2026-12-16T05-47-27.785Z` produced 17 report groups from 31 pages and isolated one page. Groups below use physical page numbers.

| Sample | Groups        | Review |
| ------ | ------------- | ------ |
| 001453 | 1, 2          |        |
| 005009 | 1–2, 3–4, 5–6 |        |
| 081950 | 1, 2          |        |
| 120766 | 1, 2          |        |
| 123638 | 1–5, 6–10     |        |
| 235010 | 1, 2          |        |
| 303756 | 1, 2          |        |
| 322000 | 1, 2–5        | 6      |

The application documents retained 189 printed result occurrences including 27 marked recaps, plus ten historical points. The two remaining occurrences are eGFR and potassium on 322000 page 6. Page 5 has accession `30199290060`, matching specimen `301-992-9006-0`. Page 6 has no such identifier. Its patient details and service date cannot establish which specimen owns the results.

Across both outputs, all 191 name/value occurrences and ten historical tuples matched the inventory. The 95 cited note spans covered all 72 reviewed passages. The review files retain 56 additional unmatched or partially matched note variants. The checks do not establish complete narrative coverage or unique measurement counts. The [visual conflicts](09-visual-review.md) remain separate from verified native readings.

The page schema does not identify every patient, provider or laboratory field. These fields remain explicitly unavailable. Grouping assumes at most one current specimen per page, keeps separate groups for conflicting collection dates and cannot establish ownership of a truly split result row. No alias dictionary or cross-report deduplication is applied.
