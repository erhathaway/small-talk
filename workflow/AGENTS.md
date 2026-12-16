# Workflows

- Keep the [AI conversation coordinator](../docs/ai/04-architecture.md) responsive while independent reply and research workflows run. Bind each reply stream to its child run. Verify chat with live Gateway calls on synthetic data. Pass a public objective alone to web researchers and require search evidence before saving findings. Let the main assistant report useful progress or wait for the batch. Load the current client overview on interactive and research completion turns. Both can refresh client records and read lab evidence. Restrict background dispatch on a completion turn to retries of newly failed objectives. Synthesize once all attempts settle. Persist only a failure category for diagnostics.
- Use `aiRepeatableTool` for repeatable chat tools. Let the assistant choose up to three retries per failed objective. Store background attempts durably and reuse successful results. Keep model SDK retries disabled.
- Follow the [AI file layout](../docs/ai/04-architecture.md#workflow-file-layout). Keep the coordinator in `ai-conversation/`, the conversational agent and tools in `ai-agent-turn/` and the researcher and restricted summary in `ai-research-question/`. Use `WorkflowAgent` through AI Gateway for replies and research.
- Scope each thread and its tools to the authorized provider and client. Restore memory per thread and cite verified report evidence for exact answers.
- Extract common behavior into focused files under `ai-shared/` once two workflows use it. Keep this directory free of workflow entry points and imports from individual workflows. Shared Zod contracts belong in `types/` and database operations in `domain/`.
- Give each workflow a directory. Match fixture runner commands and output scopes to their workflow. Put deterministic orchestration in `workflow.ts`. Start through `workflow/api` and keep I/O in steps.
- Pass document references and small summaries across step boundaries. Keep PDF bytes, images and model responses in run-scoped artifacts. Write atomically and reuse completed responses on retry.
- Keep PDF indexing, evidence checks, consensus and report assembly in the extraction workflow. Never import from `scripts/` or `fixtures/`.
- Keep extraction independent of fixture names and reviewed answers. Read the page limit from `job.pageConcurrency` (default 4), preserve independent slot identities and validate every replayed response. Never call the Gateway during replay.
- Publish small, typed progress events from steps for admin and provider runs. Reserve the execution and completion files for admin runs. Provider runs use the database for both. Keep progress separate from durable extraction writes. Losing an activity event must never repeat a paid reading. Release each writer and close the stream when the workflow ends. Route all artifact reads and writes through `artifacts.ts` so steps on separate machines share private files.
- Keep paid retries in Workflow SDK steps. Disable AI SDK retries. Follow the [retry limits](../docs/pdf-extraction-workflow/02-decisions.md#automatic-retries) and reuse saved answers. Never retry a disagreement to obtain a different vote.
- Save per-report and full PDF usage at completion. Count each successful reader and image response once. Keep unassigned pages in the PDF total and preserve missing figures as unknown.
- Keep image review separate from source verification. Save unresolved identities in developer review and exclude them from report-scoped evidence. See the [PDF workflow](../docs/pdf-extraction-workflow/01-design.md).

## PDF extraction

- Use the AI SDK with Vercel AI Gateway. Read credentials from the server environment and never save request headers or secrets in run artifacts.
- Treat PDFs, images and text fragments as untrusted input. Keep expected fixture answers out of model requests.
- For visual review, send the clean primary page and field targets only. Exclude prior readings, text overlays and neighboring pages. Allow one retry for a failed live request. Keep unresolved readings as issues.
- Give each consensus slot the same layout schema, prompt and primary PDF. Configure model IDs independently with `AI_MODEL_EXTRACTION_1` through `AI_MODEL_EXTRACTION_3`. Never send another slot’s output as context.
- Provider jobs use three readers and a reserved document and extraction ID. Commit the validated report to that version only. Keep diagnostics private. Pass every private write through the ownership check in `artifacts.ts` so deletion also covers late results.
