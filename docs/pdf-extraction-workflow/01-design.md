# PDF extraction workflow

The workflow turns a lab PDF into structured JSON with evidence for each reported field. The first development loop runs on the committed Labcorp samples without authentication, database migrations, file storage services, or a provider UI.

[Admin extraction runs](../admin-extractions/01-design.md) · [Follow one glucose result](06-follow-one-result.md) · [Decisions](02-decisions.md) · [Limitations](03-limitations.md) · [Open questions](04-open-questions.md)

Compare [page context](ideas/01-page-context.md), [model mix](ideas/02-model-mix.md), and [source fragment references](ideas/03-fragment-references.md) on the same fixtures. The [four-page comparison](ideas/05-input-comparison.md) measures exact rows, citations, cost, and latency for each input.

The [PDF library trials](ideas/04-pdf-libraries.md) cover native text, rendering, and page selection with PDF.js, and an optional OCR experiment with Tesseract.js.

The [102-row study](ideas/06-evidence-and-consensus.md) compares automatic source matching, reasoning effort, repeated calls and page context. Keep raw agreement, evidence verification and reported-field status independent. A unanimous result can still have the wrong source text.

The [completeness study](ideas/07-completeness.md) compares isolated pages with neighboring text across all 32 physical pages, including repeated results and pages without observations. The [field and chart audit](ideas/08-field-and-chart-audit.md) checks all 191 occurrences, compares 72 passages and separates visual evidence from native text. The [visual review trial](ideas/09-visual-review.md) groups chart unit conflicts and missing icon text by page for a single independent image reading.

## 1. Extraction pipeline

Keep the workflow independent of the issuing laboratory. Labcorp is the first fixture set. Only the fixture runner needs to know where those files live or how to resolve a Labcorp test ID. The workflow takes a document reference, and the issuing laboratory is a field extracted from the PDF.

Use the same prompt, Zod schema, and reconciliation logic across laboratories. Avoid assuming a specific panel name, column order, page layout, or test code. If a document omits the laboratory name, preserve that uncertainty.

```mermaid
flowchart TD
    PDF[Original PDF] --> P[Index original pages and native text]
    P --> W[Plan windows with disjoint primary pages]
    W --> A[Slot 1]
    W --> B[Slot 2]
    W --> C[Slot 3]
    A --> V[Validate each response]
    B --> V
    C --> V
    V --> F[Compare fields per primary page]
    F --> D[Reconcile reports and collections across pages]
    D --> E[Verify evidence against original PDF]
    P --> E
    E --> R[Structured lab results]
    E --> I[Extraction issues]
```

The workflow accepts the whole PDF. Each model receives the same PDF window independently. Keep page numbers tied to the original file, including when a window starts midway through the document.

| Mode | Primary pages | Context |
|---|---|---|
| Page, initial mode | One page | Configurable preceding and following pages |
| Batch | A consecutive group | Configurable overlap outside the group |
| Document | Every page in one request per slot | No additional pages |

Only primary pages produce observations. Context can supply supporting evidence. The first [window experiment](ideas/01-page-context.md) compares page-only extraction, two-page windows with a one-page overlap, surrounding context on both sides, and full-document input.

## 2. Developer experience

Run the [offline PDF evidence trial](ideas/04-pdf-libraries.md#local-results) to inspect native text and copied pages without models.

Run the standalone Workflow SDK from the repository root with Bun and Node.js installed. Choose a fixture ID or `--all` within one fixture set. The runner starts a temporary loopback listener, prints a shared run timestamp and a separate SDK run ID per PDF, and stops the listener on exit.

For a paid run, set `AI_GATEWAY_API_KEY` in `.env.local`. Each extraction slot uses its own `AI_MODEL_EXTRACTION_1`, `AI_MODEL_EXTRACTION_2` or `AI_MODEL_EXTRACTION_3` setting, defaulting to `openai/gpt-6-luna`. The image reviewer defaults to `openai/gpt-6.3-astra` through `AI_MODEL_VISUAL_REVIEW`. Both stages use high reasoning.

```bash
# Paid draft with one extraction slot and optional image review
bun run fixtures:extract-lab-results-from-pdf labcorp 322000 --live

# Paid consensus with three independent calls per page
bun run fixtures:extract-lab-results-from-pdf labcorp 322000 --live --slots 3

# Offline replay from the timestamp printed by the consensus command
bun run fixtures:extract-lab-results-from-pdf labcorp 322000 --replay <timestamp> --slots 3

# Offline replay of all eight samples from a previous three-slot --all run
bun run fixtures:extract-lab-results-from-pdf labcorp --all --replay <timestamp> --slots 3
```

Replace `<timestamp>` with the folder name printed at the start of the run, including the final `Z`. A single-PDF run only supplies answers for that PDF. For `--all`, each sample needs its own saved answers under the same timestamp. Git includes the sample PDFs and excludes the local run folders.

Only `--live` on this command can spend money. It starts fresh. Offline replay requires saved responses on disk. Replace `322000` with `--all` to process all eight PDFs.

The runner starts up to four PDFs at once, favoring larger files first. Use `--concurrency 1` to run in manifest order or `--concurrency 2` to reduce simultaneous requests. Set `--page-concurrency` to control how many pages each PDF reads at once, even for a single PDF. Both flags accept positive whole numbers and default to 4, so `--slots 3` allows up to 48 simultaneous extraction calls at the default concurrency. For example, `--concurrency 2 --page-concurrency 3 --slots 3` allows up to 18 simultaneous extraction calls. To read one page at a time across the entire run, set both concurrency flags to 1.

Each PDF keeps its own workflow ID and output directory. If a PDF fails, the runner lets active PDFs finish and skips those still waiting.

Batch, overlap and whole-document input are experiments outside this command. Use the [page context trial](ideas/07-completeness.md#reproduce) to compare them.

## 3. Local output and replay

Each invocation writes to `outputs/extract-lab-results-from-pdf/<fixture-set>/<fixture-id>/<timestamp>/`. Use the timestamp for replay and the SDK ID for inspection.

| File | Contents |
|---|---|
| `run.json` | Input identity, model settings, prompt and schema fingerprint, SDK ID, status and summary |
| `slots/<slot>/<page>.json` | Independent reading and Gateway response metadata |
| `pages/<page>/image.png` | Clean picture of the original page |
| `pages/<page>/index.json` | Numbered pieces of PDF text and their positions |
| `pages/<page>/page.pdf` | One-page copy sent to the AI in a live run |
| `pages/<page>/candidate.json` | Proposed results and the votes behind each field in a three-slot run |
| `pages/<page>/targets.json` and `review.json` | Questions selected for image review and the comparison if requested |
| `images/<page>.json` | Raw independent image reading for a selected page |
| `document.json` | Validated three-slot document containing assigned reports |
| `draft.json` | Single-slot alternative with no consensus votes. Notes requiring two readings stay in review. |
| `review.json` | Grouping decisions, repeats, unmatched notes, unassigned pages, extraction issues and visual comparisons |

### Reading a run

For sample `322000`, open `outputs/extract-lab-results-from-pdf/labcorp/322000/<timestamp>/document.json` first. Search for `Glucose` and follow the [worked example](06-follow-one-result.md). Then check `review.json` for pages left out of the reports. A successful run can still have unassigned results.

To investigate a disagreement on page 1, open `pages/1/candidate.json` alongside `pages/1/image.png`. Compare the individual answers in `slots/1/1.json`, `slots/2/1.json` and `slots/3/1.json`. The first number selects the reader and the second selects the page. For a picture with text boxes drawn on it, run `bun run debug:inspect-pdf-evidence labcorp 322000` and open `pages/001.png` under the separate folder it prints.

To investigate a failed or retried step, run `bunx workflow web` from the repository root and find the SDK run ID from `run.json`. The inspector shows how the job ran. The [side-by-side viewer proposal](ideas/12-local-extraction-viewer.md) describes a separate way to compare the extracted results with the PDF.

### Replaying saved answers

Replay rebuilds evidence and consensus from the original PDF and copies validated model responses into a new run. Check the source hash, physical page, one-page window, slot, model and response schema. Image review also requires matching PNG bytes and targets. A missing or incompatible response stops replay. For a one-slot draft from a three-slot run, omit `--slots 3`. The draft may need different image targets.

To import saved [consensus](ideas/10-page-consensus.md#replay) and [image trial](ideas/09-visual-review.md#reproduce) files, pass `--slots 3 --replay <consensus-timestamp> --images <image-timestamp>`. This explicit import reads the older trial directories. Those files lack prompt fingerprints, so check their prompt versions separately. Workflow-to-workflow replay checks the fingerprint automatically.

## 4. Directory structure

Use [scripts/fixtures/](../../scripts/fixtures/) for everyday work. Download or verify the samples, inspect their PDF text offline, or [run the full extraction](../../scripts/fixtures/extract-lab-results-from-pdf.ts). The [workflow](../../workflow/extract-lab-results-from-pdf/) owns the extraction steps and [types/](../../types/) holds shared data definitions.

Use [scripts/experiments/](../../scripts/experiments/) to study one part of extraction. Each folder keeps its commands, helpers and tests together. Run the existing `bun run fixtures:…` commands from the repository root.

| Folder | Question | Commands after `fixtures:` |
|---|---|---|
| [inputs](../../scripts/experiments/inputs/) | How does the way we show a page to the AI affect its answers? | `compare-pdf-inputs`, `score-pdf-inputs` |
| [completeness](../../scripts/experiments/completeness/) | Did we capture every result and find the right evidence? | `check-pdf-completeness`, `score-pdf-completeness` |
| [images](../../scripts/experiments/images/) | Does a second look at the page clarify a unit or symbol? | `review-pdf-images`, `score-pdf-images` |
| [reconciliation](../../scripts/experiments/reconciliation/) | Did the saved page readings end up in the correct reports? | `reconcile-pdf-reports` |

The inspector and experiment scorers share [reviewed sample rows](../../fixtures/labcorp/references.ts). The workflow never reads the answer key.

## 5. Workflow SDK

The standalone build uses the SDK’s QuickJS workflow runtime with Bun hosting the local queue endpoint. Use `bunx workflow web` for the local inspector. Keep the generated bundle and local execution history out of Git.

1. Verify the PDF checksum, index every page, render its image and prepare one-page PDFs for live calls.
2. Process up to `pageConcurrency` pages concurrently (default 4), with a separate input for each page. Wait for the group to finish before starting the next. Start all selected slots independently within each page, for at most twelve simultaneous extraction calls per PDF with three slots and the default page limit. Apply [bounded retries](02-decisions.md#automatic-retries) to transient request failures. Reuse a saved slot within a retry. A missing required slot blocks assembly.
3. Resolve page candidates and select disputed chart units and icon meanings. Request one image reading per selected page. If the optional request still fails after its retry budget, save an issue and continue. Visual agreement never upgrades the native evidence.
4. Assemble pages in physical order, validate the document and write review details separately. Keep [unassigned pages](03-limitations.md#unassigned-pages) out of report-scoped results.

The workflow passes references and small summaries between steps. Files stay local. A new invocation does not resume interrupted paid jobs. Use [SvelteKit integration](https://workflow-sdk.dev/docs/getting-started/sveltekit) and shared private storage for a deployed workflow.

## 6. Extraction schema

Extract what the PDF says with minimal interpretation. Preserve specimen identifiers, collection and report dates, panels, observations, and the links between them. A PDF can include several unrelated sample cases. Keep them separate even when collection dates match.

Capture patient and ordering provider details, laboratory identifiers, specimen type, fasting status, flags, notes, footnotes, methodology, tables, charts, and laboratory-authored interpretations. Preserve otherwise unclassified content with its source. Keep chart labels distinct from any estimated values.

Assign stable source IDs to physical pages and regions. Request a page and exact supporting text for each textual field. Match native PDF text separately and derive normalized bounds where the match is reliable. Preserve model-suggested coordinates as unverified until checked. No separate OCR pass is part of this design.

Use the [extraction contracts](05-extraction-schema.md) for model readings, page consensus and versioned application reports. Parse the entire document before consuming [reported fields](../02-domain-model.md#field-contract). Keep original date text alongside parsed dates and distinguish historical columns from current results.

## 7. Proposed consensus strategy

The [three-slot page trial](ideas/10-page-consensus.md) measures agreement, source support, latency and cost across all eight fixtures.

Use deterministic TypeScript to compare the three extractions. Match observations by report, collection, test identity, and source evidence. Matching by array index would shift every comparison after an omitted row.

| Model A | Model B | Model C | Proposed outcome |
|---|---|---|---|
| 92 | 92 | 92 | Unanimous |
| 92 | 92 | 93 | Majority, flag disagreement |
| 92 | 92 | Missing | Partial agreement |
| 92 | 93 | 94 | Unresolved |
| 92 | Missing | Missing | Insufficient evidence |
| 92 | 92 | Failed | Partial agreement |
| <0.15 | 0.15 | <0.15 | Majority, preserve comparator and flag disagreement |

Track agreement separately for the biomarker name, value, unit, reference interval, flag, collection date, and source location. Model agreement alone never verifies a value. Confirm the evidence against the PDF before presenting it as a reported fact. Keep uncertain fields explicit.

The [consensus questions](04-open-questions.md#consensus-and-reconciliation) cover thresholds, source conflicts, and failed model calls.

The [document reconciliation trial](ideas/11-document-reconciliation.md) assembles the page candidates, checks report boundaries and keeps unassigned pages in developer review.

## 8. Model selection

Start with GPT-6 Luna and high reasoning effort. Configure each slot independently through `AI_MODEL_EXTRACTION_1`, `AI_MODEL_EXTRACTION_2`, and `AI_MODEL_EXTRACTION_3` in the [root environment template](../../.env.example). The [model mix trial](ideas/02-model-mix.md) compares a Luna baseline with Terra in the third slot. Keep model selection independent of the laboratory and the window strategy.

## 9. Scope

The extraction loop ends at structured results and issues. Neon, Drizzle, Better Auth, provider and admin interfaces, permanent document storage, biomarker standardization, functional nutrition interpretation, and evaluation infrastructure are outside this workflow design.

## 10. Replay checks

A three-slot replay of all eight PDFs used 96 saved page responses and five saved image readings. The 17 reports, grouping decisions and unassigned results matched the [direct reconciliation](ideas/11-document-reconciliation.md#results) across 32 pages. Nine visual readings agreed exactly and four differed by micro symbol. Replaying from the workflow’s own files reproduced those results. One-slot replay also kept page 6 of `322000` unassigned. These comparisons measure repeatability with saved responses. They do not establish accuracy on new reports.
