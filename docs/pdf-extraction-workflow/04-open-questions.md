# PDF extraction open questions

Use the [decisions](02-decisions.md) as the baseline. Each experiment should answer a specific question with a reproducible fixture case.

## Page boundaries and evidence

- [ ] When should a continuation trigger [neighboring text](ideas/07-completeness.md)? How can we establish continuity without mixing cases?
- [ ] What additional evidence can link an [appendix without an accession](ideas/11-document-reconciliation.md) or separate multiple specimens printed on one page?
- [ ] How should a row split between pages be anchored when the test name and value appear on different pages?
- [ ] Can the Vercel runtime load the PDF.js worker, standard fonts, and canvas bindings and reproduce the [local fixture checks](ideas/04-pdf-libraries.md#local-results)?
- [ ] Which native text gaps, if any, justify testing OCR later?
- [ ] When does [returning fragment IDs](ideas/03-fragment-references.md) beat direct PDF extraction on accuracy, tokens, and elapsed time? When does the model need the visual layout?
- [ ] What evidence is enough when the same text occurs in several rows or a graph contains no native text?
- [ ] How should amended reports link to earlier reports and historical observations across [extraction versions](05-extraction-schema.md)?
- [ ] What file, page, and token limits should apply? How should encrypted or damaged PDFs fail?

- [ ] Can a held-out laboratory reproduce the [exact source matches](ideas/06-evidence-and-consensus.md) without changing the matcher?
- [ ] How should classification bands, note-only rows, and unmatched fields trigger visual review?

- [ ] When is [visual agreement](ideas/09-visual-review.md) sufficient to accept a disputed field? How often do both models agree on a wrong answer on held-out reports?
- [ ] How should complete note attribution, history and report boundaries be checked beyond the reviewed spans?

## Model selection and execution

- [ ] Does lower reasoning preserve metadata and narrative coverage as well as the reviewed table fields?

- [ ] Does a diverse model mix improve verified accuracy on unseen reports over the [three-Luna baseline](ideas/10-page-consensus.md)?
- [ ] Which models should occupy slots two and three? Compare [Luna and Terra](ideas/02-model-mix.md).
- [ ] How many page windows should run concurrently? Start by trying three windows, with up to nine model calls in flight.
- [ ] Which model errors and schema failures should retry? What timeouts and retry limits apply?
- [ ] How many failed slots make a page incomplete? When should a partial document fail entirely?
- [ ] Can a provider cancel an extraction? Can a developer rerun just one failed page and slot?

## Consensus and reconciliation

- [ ] When is a two-to-one split acceptable? What happens if all three disagree? See the [proposed comparison table](01-design.md#7-proposed-consensus-strategy).
- [ ] How should comparisons handle printed precision, capitalization, whitespace, and equivalent unit labels?
- [ ] What if two models agree on a value but cite different cells, specimens, or dates?
- [ ] Which issues block one field, one report, or the whole document? Which severity levels should developers see?
- [ ] Should any disagreements receive an additional model review, or always remain unresolved?

## Replay and retention

- [ ] Should durable storage keep full model responses or only validated fields and provenance?
- [ ] Should local runs preserve the prompt and full schema alongside their fingerprints?
- [ ] Is a dedicated run comparison command useful beyond inspecting JSON side by side?

See [report lifecycle](../05-open-questions.md#3-report-lifecycle) for identity mismatches, version history, and provider corrections.
