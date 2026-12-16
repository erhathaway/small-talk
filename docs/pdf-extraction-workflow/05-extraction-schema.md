# PDF extraction contracts

A PDF can contain several reports, each with its own collections, panels and observations. Keep a model's reading separate from field agreement and verified evidence.

| Contract            | Boundary                                                                                | Runtime schema                                         |
| ------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| LabReportExtraction | One slot's primary page, window, model, response ID and unverified output               | [labReportExtractionSchema](../../types/extraction.ts) |
| LabReportConsensus  | Three responses for one page, field votes, note variants and historical occurrences     | [labReportConsensusSchema](../../types/extraction.ts)  |
| LabDocument         | One PDF checksum, document ID, page count and extraction version containing the reports | [labDocumentSchema](../../types/lab-report.ts)         |

## Model and consensus

The [layout response](../../types/pdf-page-extraction.ts) is the model-facing part of the extraction envelope. The runner supplies identity and page ownership. A null in a response means the slot supplied no text for that field. It cannot establish that a report omitted the field.

The page trial requires three distinct response IDs in slot order with the same PDF checksum and physical page. A missing row abstains on its fields. A null from a present row participates in the vote. The consensus contract checks supporting slots against the actual values and abstentions. Keep developer issues and all note variants outside the application report. See [whole-note voting](ideas/10-page-consensus.md#why-whole-note-voting-loses-text).

## Report structure

- A report owns its laboratory, accession, patient details, ordering provider, report date, status, collections and source list. The patient information records what the laboratory printed. It cannot update a client profile or authorize a report assignment.
- A collection owns its specimen ID, type, fasting status, date and panels. Preserve the original date field. Include an ISO calendar date only when the printed evidence establishes it unambiguously.
- Each panel contains printed observations. Use an explicit missing panel name for an examined, unlabelled group. Keep repeated names as separate occurrences.
- Each observation has an ID and a role of `current`, `historical` or `recap`. Give a historical observation its own collection context. A recap is another printed occurrence. Never count a recap as an additional blood draw.
- Preserve name, value, flag, unit and reference range as separate [reported fields](../02-domain-model.md#field-contract). Preserve precision, qualifiers and comparators as text. A lab-calculated result remains a reported observation. App calculations, provider corrections, conversions and nutrition interpretation live outside this contract.
- Keep chart ticks, scale, categorical bands, highlighted interval and icon meaning separate. A reported highlight must match a printed interval. Do not derive the highlight from the numeric result.
- Attach comments, methods, footnotes, laboratory interpretations and unclassified text at the narrowest supported level. Keep additional labelled details with their own evidence. Optional sections may be omitted. Required fields always carry a status.

## Citation rules

Source IDs resolve inside the owning report. Entity and source IDs are unique across the extraction. Each citation identifies a one-based physical page. Optional PDF.js fragment indices start at zero. Character spans use a start-inclusive, end-exclusive offset inside a fragment. Bounds use the displayed page's top left as origin and fractions of its width and height.

The source text is the exact reading for the cited field. Keep the enclosing row separately. Multiple citations can support the same value on different pages. Each citation for a reported value must contain that exact text and have verified evidence. Use `native_text` for checked native evidence and `reviewed_image` for an independently verified image reading. Model agreement alone cannot set either status. Preserve uncertain readings as `unverified`.

Parse the full document at the application boundary. A field parsed on its own cannot check its report's citations. Validation checks structure, matching text, references, IDs, page limits and bounds. PDF matching still has to establish the physical row and column, text offsets, report boundaries and collection membership.

## Verification

Run `bun test` for the [contract tests](../../types/lab-report.test.ts) and page trials. The 191 reviewed row examples use isolated page containers to exercise the contract independently of document grouping. The [offline consensus command](ideas/10-page-consensus.md#replay) validates the raw slot envelopes and consensus pages. The [reconciliation runner](ideas/11-document-reconciliation.md) checks page ownership before constructing a LabDocument.
