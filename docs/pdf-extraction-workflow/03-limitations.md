# PDF extraction limitations

These constraints supplement the [MVP limitations](../03-limitations.md).

## Unassigned pages

> [!WARNING]
> **Major limitation.** Reconciliation can read a page correctly and still fail to establish which report it belongs to. A successful inventory check can include results held for developer review.

In Labcorp sample `322000`, page 5 carries an accession matching the preceding specimen. Page 6 lacks a specimen ID or accession. Shared patient details, service date and page order are insufficient to assign it. Keep page 6 and its eGFR and potassium readings in `review.json`. Exclude those occurrences from `document.json` and from report-scoped chat evidence.

The [reconciliation results](ideas/11-document-reconciliation.md#results) count **189 assigned occurrences and 2 unassigned occurrences** across the eight samples. The total of 191 measures extraction coverage.

## Other limitations

| Constraint | Consequence |
|---|---|
| Only Labcorp fixtures are available | Other laboratories may use layouts, identifiers, and terminology absent from the sample set. |
| No separate OCR pipeline | A multimodal model may read a scan, but native text matching cannot verify image-only values. Preserve the candidate and its uncertainty for developer review. |
| Native text can be incomplete or reordered | Repeated strings and split glyphs can make a coordinate ambiguous. Fall back to verified row or page evidence when possible. Never invent a precise highlight. |
| Report identity may be incomplete | [Reconciliation](ideas/11-document-reconciliation.md) assumes one current specimen per page and isolates pages with insufficient identity. Multiple collection dates can split groups. Recap links are tentative. |
| Limited page context | A header or footnote may fall outside the window. Document reconciliation must preserve unresolved links rather than borrow context from another specimen. |
| Sample files can bundle unrelated cases | Shared dates, adjacent pages, and repeated headings do not establish patient identity or a common report. |
| Model errors can be correlated | Two Luna calls may make the same mistake. Three agreeing responses do not independently prove a value. |
| Overlap increases model input | Neighbor text or pages are sent again. A model can import a neighboring result even when both pages belong to the same specimen. High reasoning effort and parallel requests can increase cost and encounter rate limits. |
| Visual evidence can disagree with native text | The [191-row audit](ideas/08-field-and-chart-audit.md) leaves 12 chart units and one icon unresolved in the layout run. The [image trial](ideas/09-visual-review.md) found agreement for those fields. Shared model errors remain possible and the image cannot distinguish visually identical Unicode symbols. |
| A rendered unit cannot establish the original Unicode character | Four readings used the micro sign (`µ`, U+00B5) where the first extraction used Greek mu (`μ`, U+03BC). Count these as equivalent only at the start of a unit. Preserve both strings and count them separately from exact matches. |
| Automatic image review covers two cases | The selector checks chart unit disagreements and icon meanings missing from native text. It can miss omitted rows, unsupported layouts and a symbol attached to the wrong legend entry. Other unresolved fields stay in the audit. |
| Whole-note voting loses passages | The [three-slot trial](ideas/10-page-consensus.md) dropped six reviewed passages even though each slot contained them. Keep original notes and use passage support when grading. |
| Narrative and history checks are selective | The 72 reviewed passages and ten historical points do not establish complete narrative attribution, chronology or report boundaries. |

The workflow produces structured extraction data and issues. Biomarker standardization, application storage, provider corrections, and nutritional interpretation have separate responsibilities in the [domain model](../02-domain-model.md).

## Local execution

The standalone SDK runner uses local files, an ephemeral loopback listener and a fixed fixture extraction version of 1. Its timestamps isolate experiments. They do not implement provider reprocessing history. Automatic recovery of interrupted runs is disabled to avoid accidentally resuming paid work. A failure between a Gateway response and its local write can still cause a duplicate charge on retry. The final pass holds all rendered pages in memory. Deployment runtime compatibility and large-document limits are unverified.
