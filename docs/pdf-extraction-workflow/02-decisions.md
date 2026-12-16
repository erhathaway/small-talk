# PDF extraction decisions

These choices define the [workflow design](01-design.md). The [experiment notes](ideas/01-page-context.md) describe settings to compare. Record unresolved choices in [open questions](04-open-questions.md).

## Inputs and page ownership

- Accept the complete PDF as the workflow input through a document reference. Use the original PDF pages as model input, preserving layout, tables, and visual context.
- Start with page-by-page extraction. Give each physical page a stable, one-based number in the original file, even when printed page numbers restart.
- Allow additional context before and after a primary page. Only the primary page contributes observations for that run of a model. Adjacent pages can supply evidence, never additional votes.
- Support the same extraction contract for configurable batches and whole-document input. A batch owns a disjoint range of primary pages. In document mode every page is primary.
- Keep laboratory-specific filenames, IDs, and sample selection in the fixture runner. The workflow must handle unfamiliar laboratories and layouts without assuming Labcorp conventions.

## PDF engine

Use Mozilla PDF.js (`pdfjs-dist`) for positioned text, page rendering, overlapping PDF windows, and citation coordinates. Build the fragment index on the original document. Keep the original page map with every window and reuse the same viewport transform for highlights.

PDF.js and pdf-lib preserved all 80 copied pages in the [local comparison](ideas/04-pdf-libraries.md#local-results). PDF.js covers both reading and copying with one engine and has a more active [release history](https://github.com/mozilla/pdf.js/releases) than [pdf-lib](https://github.com/Hopding/pdf-lib/releases). Bun and Vercel use `@napi-rs/canvas` for rendering. [Check the deployed worker and canvas binary](../sveltekit/07-deployment.md#check-pdfjs-packaging) separately from local fixture replay.

## Models and consensus

- Start with GPT-6 Luna at high reasoning effort. Give each of three model slots its own configuration through Vercel AI Gateway. Different model providers are allowed. The [Luna and Terra comparison](ideas/02-model-mix.md) proposes a first combination.
- Launch the three model calls concurrently for each input window. Keep the number of windows in flight bounded independently.
- Give each model the same PDF window, instructions, and Zod schema. Keep responses independent. Record the slot and model ID so repeated calls to one model remain identifiable.
- Compare fields page by page. Reconcile across pages only after page consensus. Never use an overlapping window or retry to increase the vote count.
- Keep unresolved disagreements visible in the extraction issues. An agreement count describes model output. A reported fact still needs supporting PDF evidence.

- Keep all narrative variants. Compare support for the same source passage across slots. Whole-note voting can discard text when headings or paragraph boundaries differ, as shown in the [page trial](ideas/10-page-consensus.md).

## Content and provenance

Use the [extraction contracts](05-extraction-schema.md) for slot responses, page votes and versioned reports. Preserve uncertainty per field. Keep each historical observation under its own collection context.

Extract all content, including nonnumeric observations, historical columns, comments, laboratory interpretations, charts, and text outside known sections. Preserve reading order and relationships between reports, collections, panels, and observations.

Capture the smallest useful source for every field, down to a cell or token where possible. Allow multiple supporting locations. Extract native PDF text and positions separately to verify candidate evidence. Keep OCR outside the initial scope.

Keep uncertain page assignments outside the application document. Retain their evidence in developer review. Preserve repeated printed occurrences and distinguish historical points from recaps. See [document reconciliation](ideas/11-document-reconciliation.md).

## Accuracy

Require 100% exact fields and citations on the reviewed fixture rows. Count omissions, duplicate names, ambiguous matches and missing evidence as failures. Report raw model output and source-resolved results separately. Never promote an unverified value based on vote count alone. Keep unreviewed output visible outside the score. See the [evidence matching trial](ideas/06-evidence-and-consensus.md).

Keep chart scales, percentile ticks, categorical bands and icon meanings separate from units, printed flags and simple intervals. Preserve the [evidence for each representation](ideas/08-field-and-chart-audit.md).

Group disputed fields by physical page for [one visual review](ideas/09-visual-review.md). Use the layout audit to select chart unit conflicts and icon meanings absent from the native text. Keep prior answers out of the image request. Record exact agreement, unit symbol differences and unresolved fields separately. Preserve the original evidence.

## Development

Use the same extraction functions in the direct Bun runner and durable workflow. Keep local run outputs under the [scoped output directory](01-design.md#3-local-output-and-replay). Single-model runs are drafts. Replay existing responses without contacting a model.

Use the [standalone SDK runner](01-design.md#5-workflow-sdk) for local durable execution. Require explicit live or offline mode. Default to four concurrent PDFs and four concurrent pages per PDF. Set the limits independently with `--concurrency` and `--page-concurrency`, with one or three independent extraction slots per page. Require all selected slots before assembly. Keep optional image review failures visible in developer review.

## Automatic retries

The [Workflow SDK](https://workflow-sdk.dev/docs/foundations/errors-and-retries) owns retries. The AI SDK makes one request per live attempt with a 180-second timeout. Each required reader has up to four step attempts per page. Each optional image review has up to two. These limits include the first attempt and any retries for file access in the same step.

| Failure | Action |
| --- | --- |
| Rate limit, temporary Gateway outage or recognized network interruption | Retry within the step budget. Wait 5, 15 and 45 seconds with up to one second of jitter. |
| Timeout, including HTTP 408 or 504, or invalid structured model output | Retry only if this was the first attempt. |
| Rejected credentials, invalid request or unknown model error | Stop the request immediately. |
| Missing required file, corrupt saved JSON, checksum mismatch or invalid or password-protected PDF | Stop the step immediately. |
| Temporary file access error | Let the SDK retry the step within its budget. |
| Unreadable evidence or disagreement | Preserve the issue. A new reading cannot resolve an evidence gap by voting again. |

When an HTTP response provides a longer `Retry-After` delay, wait at least that long. Stop if it exceeds five minutes. A successful retry occupies the same page and slot. Reuse a saved answer when the step repeats. A failed required reader blocks assembly. A failed optional model request leaves a review issue.

For example, if reader 2 on page 4 receives a rate limit and then succeeds, only that reader needs another request. The saved answer counts once toward consensus and usage. A timeout or an interruption before saving can incur charges that the usage pills cannot measure.
