# Admin extraction decisions

Use the [design](01-design.md) for the user journey and the [open questions](04-open-questions.md) for choices about storage, configuration and controls.

## Audience and scope

- Start with a developer-only fixture runner at `/admin/extractions` alongside provider invitations. Use synthetic data only.
- Enforce access on the server for the list, start action, run detail, stream, source PDF and diagnostics. Knowing a run ID grants no access. Follow the [routing rules](../sveltekit/02-routing.md).
- Start with the committed Labcorp samples. Introduce synthetic uploads through the same run experience. Keep client assignment, provider review and chat in the [provider journey](../06-hot-paths.md).

## One extraction workflow

- Use the same [extraction workflow](../pdf-extraction-workflow/01-design.md) from SvelteKit and the Bun fixture runner. Keep the CLI available for repeatable local experiments.
- Give each new extraction its own identity and results. Opening an existing run is read-only. Retrying a step keeps its original page and reader identity.
- Use the Workflow SDK to start executions and stream actual progress. A browser can disconnect, return to a run and see its saved results.
- Preserve the source PDF, original units, printed reference intervals and evidence. Keep disagreements and unresolved fields visible. Never assign a page to a report based on proximity alone.

## Run history

Keep the run list and selected result connected by a stable URL. Preserve the settings used by that execution. Distinguish execution failures from completed extractions with evidence issues. Keep the SDK inspector available for low-level execution details.

## Persistence and controls

- Use local files under `outputs/admin-extractions/` in development. Use a private Vercel Blob store for production. Keep the run index alongside the private artifacts. Neon authenticates the developer.
- List only app runs. Keep the application UUID independent of the SDK execution ID. Use the child’s stream for each PDF in a batch.
- Accept one reviewed fixture, all fixtures or a synthetic upload. Default to three readers and four pages at once per PDF, with up to four PDFs at once for a batch. Show the server’s model configuration and high reasoning setting.
- Provide **Run again** as a fresh paid operation. Preserve previous runs and let the SDK manage step retries.
- Use a table grouped by report, collection and panel. Reuse the saved PDF page image and normalized citation coordinates for the source drawer. Link to the original PDF at the cited page and allow developers to inspect individual JSON files on demand.
