# Types

- Define shared runtime contracts with Zod and derive TypeScript types with `z.infer`.
- Keep model responses separate from resolved evidence and verified reported facts.
- Keep chat evidence projections in `ai-labs.ts`. Validate each reported field against its own source text. Store the extraction and observation references with every reading.
- Use `extraction.ts` for model and consensus envelopes. Keep the model's layout response in `pdf-page-extraction.ts`. Use `lab-report.ts` for application reports and parse the complete document to enforce source ownership.
- Preserve exact reported strings. Keep unverified fields explicit and separate model agreement from evidence verification. Scope every observation to its report, collection and panel.
- Use `extraction-run.ts` for admin history, permitted artifact names and progress messages. Limit provider progress to stage, page, total pages and reader number. Use allowlisted failure reasons in progress events. Keep raw errors, headers and model responses out of the stream.
- Keep token counts and USD costs independently nullable in `extraction-run.ts`. Accept completion records without usage for older runs.
- Use `pdf-workflow.ts` for local job settings, including the positive integer `pageConcurrency` per PDF. A one-slot draft has no votes and cannot satisfy the three-source consensus contract.
- Import database row types from generated definitions. Keep database records separate from data returned to the browser.
- Keep provider-entered context and correction inputs in `client.ts`. Derive document and extraction row types from the introspected schema. Use `labDocumentSchema` to validate stored report trees before displaying or correcting results.
