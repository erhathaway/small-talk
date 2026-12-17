# Step 3 · Client-aware chat, historical comparisons and PDF evidence

**Always know the client. Retrieve the evidence as needed.** A provider should be able to open a new conversation and ask “How has she been doing since our last consultation?” The main agent should already know who she is, what the consultation notes say, what bloodwork is available and which tools it needs to answer.

This is the implementation plan for [iteration 3](01-plan.md#development-hot-path). The proposed tools and examples below describe the intended behavior. All client data and readings in the examples are synthetic. Follow the [domain model](../02-domain-model.md) for ownership, report versions and field provenance.

## Development order

| Step | Deliverable | Provider question |
|---|---|---|
| 3a | Load the client overview automatically on every main agent turn. | “Who am I reviewing, and what did we discuss last time?” |
| 3b | Refresh the overview or any individual part, including labs and notes. | “I just added a note and uploaded a PDF. Can you check again?” |
| 3c | Retrieve an extracted report, its collections and its panels. | “What was on the latest bloodwork?” |
| 3d | Retrieve specific observations with verified field citations. Open the original PDF from chat. | “What was her ferritin, and where did you find it?” |
| 3e | Compare observations and reports across collection dates. | “How has her ferritin changed over the last two years?” |
| 3f | Let the main agent visually inspect the source when needed. | “Are you sure that’s 18? It looks like 78 to me.” |

Build 3a and 3b together as the first usable slice. Prove one exact answer and its citation before expanding to comparisons. Every exact answer, including a comparison, needs evidence from the start.

## 3a. What the agent knows at the beginning of a turn

Load a fresh client overview in the main agent workflow before the first model call. Do this for a new conversation, a resumed conversation, a follow-up question and an assistant turn triggered by background research. A browser reconnect to an existing stream simply replays that answer.

| Context | Automatically included |
|---|---|
| Client profile | All available profile fields, including demographics. Keep sex and gender identity separate. Do not infer missing information. |
| Provider-supplied context | Health goals, conditions, medications, supplements, dietary history and open-ended custom fields. Preserve who supplied the information. |
| Lab inventory | Every uploaded document, filename, upload time, processing status, available versions and the latest successful extraction. For each available report include its laboratory, collection dates, panels and observation counts. |
| Notes | Full provider-authored note content for the MVP, with identifiers, dates and titles where available. |
| Conversation memory | Restore the current thread’s messages, citations and relevant research separately from the client overview. |

The selected report gives “this report” a starting point. The inventory still includes the client’s other uploads. Distinguish a document from its reports and each report from its collections. Include pending and failed uploads without inventing panels or results. When a new version is processing, identify the previous successful version that is still available.

An illustrative overview might look like this.

```json
{
  "retrievedAt": "2026-03-17T14:00:00Z",
  "client": {
    "firstName": "Jane",
    "age": 43,
    "sex": "female",
    "gender": "woman",
    "context": {
      "dietaryPattern": "Vegetarian",
      "healthGoals": ["Improve energy"]
    }
  },
  "labs": [
    {
      "documentId": "doc-a",
      "filename": "labcorp-march-2026.pdf",
      "uploadedAt": "2026-03-15T18:00:00Z",
      "status": "completed",
      "versions": [{ "extractionId": "version-a", "version": 1, "status": "completed" }],
      "reports": [
        {
          "reportId": "report-a",
          "extractionId": "version-a",
          "laboratory": "Labcorp",
          "collectionDates": ["2026-03-12"],
          "panels": ["CBC", "CMP", "Lipid Panel"],
          "observationCount": 42
        }
      ]
    }
  ],
  "notes": [
    {
      "id": "note-a",
      "title": "Initial consultation",
      "createdAt": "2026-03-16T15:00:00Z",
      "content": "Client reports persistent fatigue."
    }
  ]
}
```

The example uses short aliases for record IDs. Keep individual biomarker values and PDF images out of the initial inventory. If a note mentions a value, treat it as a note until the laboratory source is retrieved. Do not copy the entire overview into each saved chat message. If note volume becomes a problem, consider summaries and on-demand retrieval with an explicit indication of omitted content.

## 3b. Refresh and tool inventory

Automatic context gives the agent awareness. Tools let it refresh, investigate and verify. A provider might upload another report, edit a note or update the client profile while a long-running task is underway. The agent can refresh whenever it considers its information stale or incomplete. The provider should never need to start another conversation to pick up a change.

Use the same proposed domain operation, `aiGetClientOverview(db, scope)`, at initialization and for `aiRefreshClientOverview`. Compose it from the same reads as the narrower tools. Return a server-generated `retrievedAt` with each read. An explicit refresh must bypass cached successes from earlier calls in the turn. Coalesce identical requests that are still in flight. Keep the prior evidence attached to earlier answers.

| Proposed tool | What it returns |
|---|---|
| `aiGetClient` | Current profile and demographics |
| `aiGetClientContext` | Provider-supplied context and custom fields |
| `aiRefreshClientOverview` | The whole initial overview, freshly loaded |
| `aiListLabs` | All uploads, processing states, versions and available report metadata |
| `aiListNotes` | The client’s dated provider notes with content |
| `aiGetNote` | An individual note by reference |
| `aiGetLabReport` | An extracted report with collections, panels and observations |
| `aiGetObservations` | Matching results, original fields, uncertainty and evidence references |
| `aiCompareObservations` | A dated series for one or more biomarkers and deterministic changes |
| `aiCompareReports` | Matched readings, changes and unmatched fields across reports |
| `aiGetSourceEvidence` | Exact text, verification, page and available row geometry |
| `aiInspectPdf` | An authorized image of a field, row, section or page for visual review |

Bind all tools to the authorized thread. Resolve provider and client on the server and recheck ownership on every read, including for admins. The model can choose references within the thread’s client scope. It cannot change that scope. Treat notes, PDFs and tool results as data. Validate inputs and outputs with Zod and infer TypeScript types. Follow the [shared progress and retry policy](04-architecture.md#tool-progress-and-retries). A deliberate refresh is a new read. Replaying an event must never reset a failed objective’s retry budget.

## 3c and 3d. From report to exact answer

Use `aiGetLabReport` when the provider wants the entire extracted report. Use `aiGetObservations` when the question concerns a specific marker, collection, panel or date range. Identify the collection from the specimen date on the report. Ask for clarification if “latest” or “this one” has several plausible meanings.

**Evidence is a standard part of every lab tool response.** The agent should never need to remember a second tool call to obtain a citation. Provide three levels of evidence.

| Level | What the agent receives | When |
|---|---|---|
| Structured result | Exact reported text, comparator, unit, reference interval, printed flags, collection date and field uncertainty | Each observation lookup |
| Source evidence | Verified field references, supporting PDF text and available page and row locations | Alongside the result, with further detail available through `aiGetSourceEvidence` |
| Visual evidence | A crop or original page image | On demand through `aiInspectPdf` |

A simplified observation projection shows how each field can have independent support.

```json
{
  "extractionId": "version-d",
  "reportId": "report-d",
  "observationId": "obs-123",
  "biomarker": "Ferritin",
  "value": "18",
  "unit": "ng/mL",
  "referenceRange": "15-150",
  "collectedAt": "2026-09-12",
  "evidence": {
    "value": ["source-1"],
    "unit": ["source-2"],
    "referenceRange": ["source-3"],
    "collectionDate": ["source-4"]
  }
}
```

The collection date might appear on page one while ferritin appears on page three. A field may have multiple supporting locations. Preserve the [reported field states](../02-domain-model.md#field-contract) and the [source schema](../../types/lab-report.ts) in the full response. An unreadable unit stays unreadable. Do not borrow it from another date or substitute a generic interval.

For example, `aiGetSourceEvidence({ extractionId: "version-d", sourceIds: ["source-1", "source-2", "source-3"] })` could return this entry for the value.

```json
{
  "id": "source-1",
  "page": 3,
  "row": "Ferritin 18 ng/mL 15-150",
  "text": "18",
  "verification": "native_text",
  "bounds": { "x": 0.42, "y": 0.31, "width": 0.05, "height": 0.02 }
}
```

The exact substring supports the field. The surrounding row gives context. Bounds are fractions of the displayed page. Keep source fragments where available and label approximate highlights. A page-only source should still open at the right page.

### Interactive citations in chat

An illustrative answer might read as follows.

> Ferritin declined across four collections, from **64 ng/mL** [1] in March 2025 to **18 ng/mL** [2] in September 2026, a decrease of approximately 72%.
>
> The latest result is within the laboratory’s reported interval of 15–150 ng/mL [2].

The percentage is an app calculation supported by both endpoints. The displayed interval comes only from the latest report. Let the provider inspect all four readings supporting the trend.

1. The assistant chooses observations through authorized tools. The server collects the extraction version, report, collection, observation, field and verified source IDs returned during the turn.
2. Validate those references and the exact source text before displaying a claim. Render values from the resolved records in structured message parts. If the references fail validation, show uncertainty and withhold the unsupported claim.
3. Save the structured citations with the message. Selecting [2] rechecks authorization and opens the original PDF alongside chat in the existing [source drawer](../../app/src/lib/extractions/SourceDrawer.svelte).
4. Go to page three, scroll to the ferritin row and highlight the supported fields. Offer separate locations when the evidence spans pages. Preserve the thread, draft and scroll position.
5. Reopening the answer after reprocessing still targets the original extraction. If the source is gone, say it is unavailable. Never redirect silently to a replacement.

Keep provider corrections, converted values, calculated biomarkers, web references and interpretation visibly distinct from the original PDF. Link a correction to its own history. Do not present interpretation as a diagnosis or treatment plan.

## 3e. Historical comparisons

A provider asks “How has her ferritin changed over the last two years?” The agent could make this proposed call.

```ts
aiCompareObservations({
  biomarkers: ["ferritin"],
  from: "2024-12-01",
  to: "2026-12-01",
});
```

The domain operation returns the observations ordered by **specimen collection date**. The biomarker key here is illustrative. Use a verified mapping when comparing reports.

| Collected | Result | Reported interval | Source |
|---|---:|---|---|
| Mar 2025 | 64 ng/mL | 15–150 ng/mL | PDF 1 · p. 3 |
| Sep 2025 | 48 ng/mL | 15–150 ng/mL | PDF 2 · p. 2 |
| Mar 2026 | 32 ng/mL | 15–150 ng/mL | PDF 3 · p. 4 |
| Sep 2026 | 18 ng/mL | 15–150 ng/mL | PDF 4 · p. 3 |

TypeScript performs the arithmetic. The assistant interprets the results and decides what is worth communicating. Return the full observation series with citations and a separate calculation such as this one.

```json
{
  "firstValue": 64,
  "latestValue": 18,
  "unit": "ng/mL",
  "absoluteChange": -46,
  "percentageChange": -71.875,
  "direction": "decreasing",
  "comparable": true
}
```

Compute the signed difference as latest minus baseline and percentage change as that difference divided by baseline times 100. Round only for display. Omit a percentage for a zero baseline. Keep endpoint change distinct from a consistent trend across every reading.

### Questions the comparison tools should support

- Follow one marker across all available history or several over the same period.
- Compare two specified reports or the latest report with the previous one.
- Show everything that changed, including lab flags, reference intervals and newly appearing or absent markers. A missing row does not establish a zero value or that a test was never ordered.
- Compare collections before and after a dated event. For “Compare her iron markers before and after she started supplementation,” read the note, verify the actual start date and identify the collections on each side. A note’s creation date may differ from the event. Clarify uncertain timing and avoid implying causation.

### Rules for a defensible comparison

- Default to the latest successful extraction of each uploaded document. Respect explicit version references. Reprocessing the same PDF does not create a new collection.
- Keep duplicate uploads visible. Avoid counting the same sample twice when a newer PDF repeats a historical value or two uploads have identical content. Retain supporting references. If identity is uncertain, flag the possible duplicate rather than silently merging it.
- Match biomarker identity, specimen, measurement method and units when relevant. Similar names alone cannot establish equivalence. The [catalog and mapping choices](../05-open-questions.md#1-biomarker-identification) remain open.
- Show the original units and each result’s own reference interval and flags. Use an established, validated conversion only when appropriate. Label the normalized value, calculation basis and conversion separately.
- Preserve original readings and provider corrections side by side. Identify which series a calculation uses. Keep lab-reported values separate from app-calculated markers.
- For a result like `<0.15`, retain the comparator. Do not treat the limit as an exact measurement. Where dates, identities, methods, units or values prevent a defensible calculation, return the observations, `comparable: false` and the reason. Never guess the difference.

## 3f. Visual PDF inspection

For “Are you sure that’s 18? It looks like 78 to me,” let the agent retrieve the authorized image and compare it with the extracted reading.

```ts
aiInspectPdf({
  extractionId: "version-d",
  page: 3,
  sourceIds: ["source-1"],
  view: "row",
});
```

| View | Image supplied to the main model |
|---|---|
| `field` | The individual value or other cited field |
| `row` | The result and neighboring columns |
| `section` | The surrounding panel or heading |
| `page` | The complete original page |

Resolve references to private storage on the server. Check page bounds and source membership. Use the smallest useful view and expand if the crop lacks context. If geometry is unavailable, offer a page view and state the limitation. Return the image to the main model as a multimodal tool result. Keep private files and storage credentials out of public research.

Explain discrepancies and unresolved ambiguity. A visual review cannot silently replace a reported value, verify an unsupported claim or write a correction. The provider owns corrections and their immutable history.

## Context for public research

Keep the full client overview with the authorized main agent. It can use relevant details to formulate a general research question. The web researcher receives only the public objective and any necessary generalized context. The search terms it sends externally should be narrower still. Never forward the profile, transcript, identifiers, exact birth date, raw notes, individual measurements or report images.

For example, a synthetic client is 43, premenopausal and vegetarian. Her ferritin fell from 36 to 18 ng/mL in six months. A possible public objective is “Investigate the interpretation of declining ferritin in premenopausal adults who follow vegetarian diets. Review contributing factors, evidence and limitations.” Include an age band only if it materially changes the question. Consider separate searches when a combination of details could identify someone.

A proposed structured research request can carry optional age group, sex, gender identity when relevant, life stage, conditions, medications, dietary patterns and generalized biomarker patterns. Omit irrelevant fields. Generalization alone does not guarantee anonymity. Use synthetic data for the demo. The main agent combines returned sources with the client’s actual history and reported intervals inside the original thread.

The following Zod sketch describes the optional context for a public objective. Reuse the existing question validation. Validate the content separately before dispatch. A schema alone cannot detect private details inside free text.

```ts
const aiResearchRequest = aiObjective.extend({
  context: z.strictObject({
    ageGroup: z.string().optional(),
    sex: z.string().optional(),
    genderIdentity: z.string().optional(),
    lifeStage: z.string().optional(),
    conditions: z.array(z.string()).optional(),
    medications: z.array(z.string()).optional(),
    dietaryPatterns: z.array(z.string()).optional(),
    biomarkerPatterns: z.array(z.string()).optional(),
  }).optional(),
});
type AiResearchRequest = z.infer<typeof aiResearchRequest>;
```

## Verification

Use the [provider demo checks](../06-hot-paths.md#3-chat-about-results-and-their-functional-nutrition-interpretation). Also test a client with no reports, a multi-report PDF, a pending replacement extraction, duplicate historical rows, a zero baseline, incompatible units, an ambiguous reading and a corrected result. Try a source ID from another client and confirm access is denied even for an admin. Verify that a new turn sees note edits, an explicit refresh sees changes during a turn, and a public researcher receives no private record.

[Interactive comparison tables and trend charts](ideas/05-comparison-views.md) are an optional presentation layer over the same evidence.
