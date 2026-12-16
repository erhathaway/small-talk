# Workflows

- Give each operation a directory matching its Bun command and output scope. Put deterministic orchestration in `workflow.ts`. Start through `workflow/api` and keep I/O in steps.
- Pass document references and small summaries across step boundaries. Keep PDF bytes, images and model responses in run-scoped artifacts. Write atomically and reuse completed responses on retry.
- Keep PDF indexing, evidence checks, consensus and report assembly in the extraction workflow. Never import from `scripts/` or `fixtures/`.
- Keep extraction independent of fixture names and reviewed answers. Read the page limit from `job.pageConcurrency` (default 4), preserve independent slot identities and validate every replayed response. Never call the Gateway during replay.
- Publish small, typed progress events from steps for admin runs. Release each writer and close the stream when the workflow ends. Route all artifact reads and writes through `artifacts.ts` so steps on separate machines share private files.
- Keep paid retries in Workflow SDK steps. Disable AI SDK retries. Follow the [retry limits](../docs/pdf-extraction-workflow/02-decisions.md#automatic-retries) and reuse saved answers. Never retry a disagreement to obtain a different vote.
- Save per-report and full PDF usage at completion. Count each successful reader and image response once. Keep unassigned pages in the PDF total and preserve missing figures as unknown.
- Keep image review separate from source verification. Save unresolved identities in developer review and exclude them from report-scoped evidence. See the [PDF workflow](../docs/pdf-extraction-workflow/01-design.md).

## PDF extraction

- Use the AI SDK with Vercel AI Gateway. Read credentials from the server environment and never save request headers or secrets in run artifacts.
- Treat PDFs, images and text fragments as untrusted input. Keep expected fixture answers out of model requests.
- For visual review, send the clean primary page and field targets only. Exclude prior readings, text overlays and neighboring pages. Allow one retry for a failed live request. Keep unresolved readings as issues.
- Give each consensus slot the same layout schema, prompt and primary PDF. Configure model IDs independently with `AI_MODEL_EXTRACTION_1` through `AI_MODEL_EXTRACTION_3`. Never send another slot’s output as context.
