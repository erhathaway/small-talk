# Admin extraction runs

The [PDF extraction workflow](../pdf-extraction-workflow/01-design.md) reads a lab report. The admin page lets a developer watch it work, inspect the evidence and return to a particular run. The first milestone is a complete trip from a committed Labcorp fixture to a saved, readable result.

[Decisions](02-decisions.md) · [Limitations](03-limitations.md) · [Open questions](04-open-questions.md)

## 1. Start a run

**Admin → Workflows** opens the Workflow SDK dashboard in a new tab. Locally it reads the checkout’s runs on the same dev server. Production links directly to [Small Talk on Vercel Workflows](https://vercel.com/ethans-projects-22d3b674/small-talk/workflows?environment=production). Preview deployments select the preview environment. Both require Vercel project access.

Open **Admin → Playground** for the Extractions Playground at `/admin/playground`. Choose **Run extraction**, select a synthetic fixture by name or Labcorp test number and start the workflow. Open the new run immediately. The browser can leave the page while the workflow continues.

Choose **Upload a synthetic PDF** for a local file up to 4 MB. **Run all** creates one entry for each reviewed fixture and schedules them in groups. **Run again** checks the saved source against its checksum before starting a new paid execution. Both entry points identify the exact source bytes by checksum. Running the same PDF again creates a separate entry with its own settings, activity and results. A fixture can contain unrelated cases and has no implied provider or client.

Use the [Small Talk design system](../sveltekit/05-design-system.md). Keep the run list visible beside the selected run on wide screens. On narrow screens, let the developer return to the same position in the list.

```text
Admin / Extractions                                  [ Run extraction ]

Run history                  Comprehensive metabolic panel · 322000
                             Processing · 2 of 6 pages checked
● Metabolic panel
  Processing                 Results   Activity   Issues   Raw output
✓ Lipid panel
  2 reports · 14 s           Page    Reader 1   Reader 2   Reader 3   Evidence   Image
! NMR LipoProfile              1       Done       Done       Done      Checked     —
  Review needed                2       Done       Done       Done      Checked     —
✓ Hemoglobin A1c               3       Done       Reading    Done      Waiting     —
  2 reports · 8 s              4       Reading    Reading    Done      Waiting     —
                               5       Waiting    Waiting    Waiting   Waiting     —
                               6       Waiting    Waiting    Waiting   Waiting     —
```

The example illustrates the two-pane layout. Each history entry needs enough detail to distinguish repeat runs of the same PDF, including its start time. Selecting an entry opens `/admin/playground/[extractionId]`. Reloading that URL or switching between runs must never start a new extraction.

### Settings and access

Follow [database setup](../sveltekit/03-authentication.md#database-setup) and select the admin identity. Start the app with `bun run dev` and open [Extractions Playground](http://localhost:5173/admin/playground). The app uses `AI_GATEWAY_API_KEY` locally. All starts are live and incur charges. For an offline run, use [CLI replay](../pdf-extraction-workflow/01-design.md#3-local-output-and-replay).

| Setting | Default | Effect |
|---|---|---|
| Readers per page | 3 | Three independent readings give consensus. One gives a draft. |
| Pages at once | 4 | Set from 1 to 16 per PDF. Each request still reads one physical page. |
| PDFs at once | 4 | For **Run all**, choose from 1 to the size of the fixture set. |

The defaults allow up to 48 simultaneous extraction requests in one batch. Each reader uses its own `AI_MODEL_EXTRACTION_1`, `AI_MODEL_EXTRACTION_2` or `AI_MODEL_EXTRACTION_3` setting, defaulting to GPT Luna. Image checks use `AI_MODEL_VISUAL_REVIEW`, defaulting to GPT Astra. Reasoning is high. The UI shows these settings read-only.

## 2. Follow the work

```mermaid
flowchart TD
    A[Admin form action] --> B[Authorize and resolve the private PDF]
    B --> C[Record the run and start the workflow]
    C --> D[Index the PDF]
    E[Bun fixture runner] --> D
    D --> F[Read pages with independent readers]
    F --> G[Check agreement and PDF evidence]
    G --> H{Chart or symbol needs review?}
    H -->|Yes| I[Review the page image]
    I --> J[Reconcile reports]
    H -->|No| J
    J --> K[Save reports and diagnostics]
    D -.-> S[Workflow progress stream]
    F -.-> S
    G -.-> S
    I -.-> S
    J -.-> S
    K -.-> S
    S --> L[Selected run]
    K --> L
```

The SvelteKit form action calls `start()` and records the SDK run ID. Each workflow step can publish progress with `getWritable()`. When a developer opens a run, an authorized server endpoint resolves its SDK ID and reads the durable stream with `getRun()` and `getReadable()`. The browser needs only the Small Talk URL.

Use the SDK’s [streaming API](https://workflow-sdk.dev/docs/foundations/streaming) for activity. Define the event contract with Zod and infer its TypeScript type. The [event schema](../../types/extraction-run.ts) describes the messages. The server sends each as a numbered server-sent event. On reconnect, the browser supplies the last event ID and the server resumes at the next SDK chunk.

| Event | Information for the page |
|---|---|
| `indexing`, `indexed` | Start time, then the number of physical pages |
| `retrying`, `read-failed` | Page, reader or image check, attempt, reason and scheduled retry time when applicable |
| `reading`, `read` | Page, reader slot, elapsed time and available token and cost figures |
| `checked` | Page checked against the original evidence |
| `reviewing`, `reviewed`, `review-failed` | Page and outcome |
| `assembling` | All required page readings are in. Report grouping has begun. |
| `saved` | Results and diagnostics are available. Check SDK status for failed runs. |

A **slot** is one independent reading of one page. Three readers can finish in any order. Update the matching page and slot so a retry or repeated event cannot count as another vote. Count each checked page once. Show indexing and reconciliation as separate stages. A page can finish with unresolved evidence.

On reconnect, resume from the last consumed stream position or rebuild the selected view from the beginning. Stop listening to the previous run when switching. Closing a tab only closes that viewer’s connection. Check the SDK run status and saved output on load so a disconnected viewer can recover even if a final event was missed. Keep PDF contents and raw model answers out of progress messages.

## 3. Inspect a result

| View | What a developer can inspect |
|---|---|
| Results | Reports, collection dates, panels, exact values, comparators, flags, original units, printed reference intervals and source pages |
| Activity | The page grid, individual reader timings, image review, elapsed time and available usage figures |
| Issues | Reader disagreements, missing evidence, ambiguous boundaries, unassigned pages and fields held for review |
| Raw output | Links to the final document, review diagnostics, page candidates, individual answers, consensus and image review |

The pills beside a report show total tokens and Gateway cost in USD for its assigned pages. The run heading and history show totals for the entire PDF, including unassigned pages. In fixture `322000`, the sixth page counts toward the run even when it belongs to neither displayed report.

Count each saved reader response and successful image review once. Sum before rounding the cost to five decimal places. If a response lacks a price or token count, show that figure as unavailable for the affected report and run. These figures describe saved readings and can exclude charges for failed attempts.

The workflow saves these totals in `completed.json`. For older runs, the server reconstructs totals from saved responses and page assignments once per server process without calling the models.

Select an underlined biomarker, value, unit, range or flag to open the source drawer on the right. For example, in fixture `322000`, select the glucose result `70` and then its range `70-99`. Each selection points to its own place on the page. Use the source selector when the same field has several citations. Zoom in for small print or choose **Open PDF** to read the entire report.

The drawer uses the private page image saved by the workflow. A solid outline marks the saved area. When a citation has only a text fragment, the drawer reads that page’s index on demand and shades the approximate row with a dashed outline. If neither location is available, show the cited page without a highlight.

Keep a missing unit visibly uncertain. Keep current values, historical values and recaps distinct. An image reading can support a review without establishing that a field is verified. See the [worked glucose example](../pdf-extraction-workflow/06-follow-one-result.md) for the path from a row to its PDF evidence.

Expand an entry in **Issues** to inspect its explanation, saved candidate text or image comparison, and links to the original PDF pages. Entries without a known page link to the whole PDF. A candidate transcription remains unverified.

For example, open fixture `322000`. Its last page can contain readable results without enough evidence to identify their specimen. Show that page and the reason in **Issues**. Keep its results out of the assigned reports. See [unassigned pages](../pdf-extraction-workflow/03-limitations.md#unassigned-pages).

**Activity** shows the most recent [model retry](../pdf-extraction-workflow/02-decisions.md#automatic-retries) for each page and reader or image review. A scheduled time is the earliest expected retry. A later success marks the request as recovered.

Use the Workflow SDK inspector for individual step failures, execution history and retry details. Keep the admin page focused on the lab report, its evidence and the extraction decisions.

## 4. Keep runs and files separate

The SDK owns execution, retries and the durable activity stream. Small Talk saves the records and files under `outputs/admin-extractions/` during development. Production uses `admin-extractions/` in a **private Vercel Blob store**. Connect that store to the Vercel project and supply its server-only `BLOB_READ_WRITE_TOKEN`. Production requires the private store even when using a local production preview.

Neon supplies authentication and admin permissions. Fixture runs have no client ID and require no extraction table. The application UUID selects the entry. Each index record stores the creator, source name, optional fixture number, checksum, model settings, concurrency and launch ID. A batch shares a launch ID. Each PDF records its own SDK execution ID for streaming in `execution.json`.

Save the effective settings with the run so a later change to the defaults cannot change the explanation of an earlier result. A successful SDK execution can still produce a result with issues. Preserve that distinction when mapping to [extraction status](../02-domain-model.md#version-status).

Storage paths are relative to the admin extraction root. A draft writes `draft.json` in place of `document.json`. Image files and review records depend on the questions raised by each page.

```text
index/<extraction-id>.json
runs/<extraction-id>/
  original.pdf
  execution.json
  completed.json
  document.json
  review.json
  pages/<page>/
    image.png
    index.json
    page.pdf
    candidate.json
    targets.json
    review.json
  slots/<slot>/<page>.json
  images/<page>.json
```

Keep each run isolated. Resolve storage paths on the server from the authorized run. The [CLI output layout](../pdf-extraction-workflow/01-design.md#3-local-output-and-replay) remains available for local experiments and offline replay.

## 5. Code organization

| Location | Responsibility |
|---|---|
| `app/src/routes/(admin)/admin/playground/[[extractionId]]/` | Shared list and detail page, start action, dialog, activity and results |
| `app/src/routes/(admin)/admin/playground/[id]/` | Authorized `stream` and `file` endpoints |
| `app/src/lib/server/extractions.ts` | Storage root, authorization, record lookup and history |
| `app/src/lib/server/extraction-results.ts` | Validate report ownership and select table fields and diagnostics |
| `workflow/extract-lab-results-from-pdf/` | Batch orchestration, PDF processing, shared storage and SDK progress |
| `types/extraction-run.ts` | Runtime contracts for records, events, review summaries and downloadable files |

## 6. Milestones and demo checks

1. **Admin fixture runner.** Start a fixture, watch individual pages progress, switch to a different run, then return and refresh. Confirm the original run ID is unchanged and its results and issues can be reopened. Verify a provider cannot read the list, detail, stream or PDF directly.
2. **Synthetic uploads.** Upload a PDF through the same interface. Run it twice and verify that the two entries retain independent results and refer to the correct private source.
3. **Evidence viewer.** Select a reported value and open its source page. Highlight the row or field when reliable coordinates exist.
4. **Provider integration.** Bind an upload to one authorized client, persist the structured report and keep developer diagnostics separate. Follow the [provider milestones](../06-hot-paths.md).
5. **Chat integration.** Answer exact-value questions from verified evidence for the selected client and link back to the PDF.
