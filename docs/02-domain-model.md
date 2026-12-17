# Domain model

A PDF records what the laboratory reported. An extraction is a versioned reading of that evidence. Provider corrections, app calculations, and interpretations each have a separate origin. Preserve those distinctions in storage, report views, and chat.

## Providers and clients

The internal MVP opens reports first and offers chat on demand. Provider self-registration requires an admin invitation. The [authentication design](auth/01-design.md) also describes accounts created directly by an admin. Use [Better Auth locally and Neon Auth on deployments](sveltekit/03-authentication.md) for email and password sign-in without MFA. A provider signs in, selects a client, reviews that client’s reports, and chats about the results. The person using Small Talk and the person whose bloodwork appears in the PDF have distinct identities.

| Identifier | Meaning | How the server resolves it |
|---|---|---|
| `userId` | The ID Better Auth assigns to a user when they sign up | Read the user ID from the server-resolved identity. |
| `providerId` | The professional managing the client record | Verify that a provider profile exists for the signed-in user. |
| `clientId` | The person whose labs are under review | Load the selected client within the provider’s authorized records. |

Every active user has a provider profile. An admin has an additional `administrators` row referencing that same provider ID. Admin access adds invitation management and extraction diagnostics. It never grants access to another provider’s clients or lab reports.

Each client record has one managing provider through `clients.provider_id`. A provider can manage many clients. A client can have a full lab history without a login.

A report belongs to a client. Record who uploaded it separately. A conversation belongs to the provider and concerns exactly one client. Enforce valid provider and client pairs in the database, for example with a composite foreign key from `ai_conversations(provider_id, client_id)` to `clients(provider_id, id)`. Check that any attached report also belongs to that client.

### One login, many clients

The proposed schema uses `providers.id` as both its primary key and a foreign key to the managed Neon Auth user ID. The same value identifies the login as `userId` and the professional profile as `providerId`. A valid session alone doesn't grant provider access.

An admin approves Jane’s email. Jane registers as a provider and adds Michael as one of her clients.

| Person | Better Auth `userId` | Provider `providerId` | Client `clientId` |
|---|---|---|---|
| Jane | `usr_jane` | `usr_jane` | — |
| Michael before portal access | — | — | `cli_michael` |
| Michael after portal signup | `usr_michael` | — | `cli_michael` |

Michael’s client record keeps `provider_id = usr_jane` throughout. If Jane invites him to the [white-label portal](#future-white-label-client-portal), an access grant links `usr_michael` to `cli_michael`. His reports stay attached to the same client record. He can discuss shared results in his own chats while Jane’s conversations stay private.

### Client context

A provider can start a client record without entering any descriptive details. The record still has a client ID and managing provider. All of the following fields are optional.

| Group | Fields |
|---|---|
| Profile | Name, date of birth, sex as reported by the laboratory |
| Collection | Collection dates and fasting status, associated with the relevant collection |
| Provider context | Symptoms, health goals, medications, supplements, dietary history, provider notes |

Use Zod schemas for known fields. Provider-defined fields have a label and a text value. For example, a provider could add “Usual breakfast time” without a schema migration. Preserve the source of each entry so a provider note cannot silently overwrite a fact extracted from the PDF.

### Conversation memory

A provider can start or resume multiple threads for the selected client in one chat interface. Save ordered messages, tool references, and interactive citations for each thread. Restore that thread’s context when it resumes. Provider-added client context is available separately. See [chat and memory](05-open-questions.md#4-chat-and-memory) for unresolved behavior.

Chat opens from report review. Selecting a citation opens the relevant PDF page or row and preserves the current thread. Run background analysis through the Workflow SDK within the same provider and client scope. See [background analysis](05-open-questions.md#5-background-analysis) for the remaining choices.

## Domain operations

Use a client-scoped functional API. The following TypeScript examples illustrate the proposed interface. See [application boundaries](01-architecture.md#application-boundaries) for directory responsibilities.

```ts
const reports = clientReports(database(), locals.user, clientId);
const versions = await reports.list();
const result = await reports.find(extractionId);
const corrections = await reports.history(extractionId);
```

The server verifies the selected client when opening the record. Every subsequent query must stay within that scope, even when the caller supplies a valid report ID for a different client.

For a workflow step, resolve the authorized job to one PDF and extraction version. Keep the client association fixed throughout parsing, including retries. Handling an identity mismatch is a [report lifecycle question](05-open-questions.md#3-report-lifecycle).

```ts
const job = await openExtractionJob(jobId);
await job.recordExtraction(extraction);
```

For chat, load the conversation within the provider’s scope and bind read-only tools to its client. For a [historical comparison](ai/06-step-3-plan.md#3e-historical-comparisons), the model supplies biomarkers and optional filters. The thread fixes the provider and client. This example uses the proposed comparison operation.

```ts
const threads = aiConversations(database(), locals.user, clientId);
const conversation = await threads.load(conversationId);
if (!conversation) throw new Error("Conversation unavailable");

return aiCompareObservations(conversation, { biomarkers: [biomarkerId] });
```

Switching clients must also switch chat history, tool context, and cached results. A delayed response for one client must never appear in another client’s thread.

## Reports and extraction versions

A client can have multiple documents. One document can contain several reports, and each report can include multiple collection dates. The document owns the extraction version. Each result identifies its version, report, and collection. Use the collection shown for that observation, even if the same row also contains a historical value.

```mermaid
erDiagram
    USER ||--o| PROVIDER : authenticates
    PROVIDER ||--o{ CLIENT : manages
    CLIENT ||--o{ LAB_REPORT : has
    PROVIDER ||--o{ CONVERSATION : owns
    CLIENT ||--o{ CONVERSATION : concerns
    CONVERSATION ||--o{ MESSAGE : contains
    CLIENT ||--o{ DOCUMENT : has
    DOCUMENT ||--o{ LAB_REPORT : contains
    LAB_REPORT ||--o{ COLLECTION : includes
    COLLECTION ||--o{ LAB_RESULT : groups
    DOCUMENT ||--o{ DOCUMENT_PAGE : contains
    DOCUMENT ||--o{ EXTRACTION : undergoes
    EXTRACTION ||--o{ MODEL_EXTRACTION : records
    LAB_REPORT ||--o{ LAB_RESULT : includes
    LAB_RESULT ||--o{ RESULT_CORRECTION : tracks
    EXTRACTION ||--o{ LAB_RESULT : produces
    LAB_RESULT }o--o| BIOMARKER : identifies
    LAB_RESULT ||--o{ RESULT_SOURCE : supported_by
    RESULT_SOURCE }o--|| DOCUMENT_PAGE : references
    EXTRACTION ||--o{ EXTRACTION_ISSUE : has
```

| Entity | Meaning |
|---|---|
| `Document` | Original uploaded PDF |
| `DocumentPage` | Individual page within the PDF |
| `LabReport` | One of potentially many reports in a PDF |
| `Collection` | A specimen collection event with its own date and supporting evidence |
| `Extraction` | One version of the PDF extraction, including consensus results |
| `ModelExtraction` | One model slot’s attempt for a window within an extraction version |
| `ResultCorrection` | Provider amendment to a result with immutable history |
| `LabResult` | An individual reported observation |
| `Biomarker` | Mapping to an established source and external identifier |
| `ResultSource` | Evidence supporting an extracted field |
| `ExtractionIssue` | Something missing, unreadable, inconsistent, or ambiguous |

## Extraction lifecycle

Check for identical file hashes within the selected client’s uploads. Notify the provider and continue processing both files. A duplicate upload is a separate document. Reprocessing an existing PDF creates a new version of that document’s extraction. A workflow retry resumes the same version.

The [PDF extraction workflow](pdf-extraction-workflow/01-design.md#1-extraction-pipeline) compares three concurrent model responses per window. Resolve field agreement by primary page, then reconcile the document across pages. Never combine one collection’s value with another’s reference range. Check each claim against its sources. Leave unresolved fields uncertain.

A model attempt identifies the extraction version, window, slot, and model. See [workflow open questions](pdf-extraction-workflow/04-open-questions.md) for response retention and failure handling.

### Provider storage

The [provider workspace](sveltekit/06-provider-reports.md) stores one `lab_documents` row per upload. Each `lab_extractions` row holds a validated JSON report tree with its collections, panels, observations and citations. The extraction UUID plus the observation ID identifies a result. Corrections append to `result_corrections` and remain local to that version. Database triggers protect terminal results, audit writes and queue file cleanup on cascades. The original file and per-version evidence live in private storage.

### Version status

Track processing on each extraction version. A failed or incomplete run may have no report rows. A completed report from a previous run must never prevent a new version from running.

```ts
export const extractionStatusSchema = z.enum([
  "processing",
  "ready",
  "ready_with_issues",
  "failed",
]);

export type ExtractionStatus = z.infer<typeof extractionStatusSchema>;
```

In a retry, check the version associated with the job before writing results.

```ts
if (version.status === "ready" || version.status === "ready_with_issues") {
  return;
}
```

Persist results transactionally and make writes idempotent per version. Preserve earlier results, citations, and corrections. A partially readable PDF can still yield useful observations. Show providers the field uncertainty. Restrict model outputs, issue queues, and diagnostics to admins at `/admin`.

## Field contract

[ReportedField and LabResult](../types/lab-report.ts) define the application contract. Parse the enclosing [LabDocument](pdf-extraction-workflow/05-extraction-schema.md) to check page bounds, ID uniqueness and citation ownership. Only a reported field carries an accepted value.

| Status | What the user sees |
|---|---|
| Reported | 92 mg/dL |
| Missing | Not provided in the report |
| Unverified | The reading could not be verified |
| Unreadable | Unable to read this value |
| Ambiguous | Multiple possible values found |
| Not applicable | Not applicable |
| Extraction failure | Unable to extract this information |

Use `missing` only if the relevant portion of the report was examined and the field was absent. Use `unreadable` for illegible evidence and `extraction_failed` when processing failed to establish the field. A failed model call alone does not establish that a laboratory omitted a value.

## Source attribution

A reported field references one or more verified sources in the same document and extraction. Capture the PDF page, row, exact text, and bounding box wherever possible. Normalize coordinates relative to the displayed page. If only a page can be verified, link to it without highlighting a guessed location.

For example, a synthetic result on page 3 has no printed flag.

```ts
const sources = [
  { id: "src_name", page: 3, verification: "native_text", text: "Glucose" },
  { id: "src_value", page: 3, verification: "native_text", text: "92" },
  { id: "src_unit", page: 3, verification: "native_text", text: "mg/dL" },
  { id: "src_range", page: 3, verification: "native_text", text: "70-99" },
];

const result: LabResult = {
  id: "result_123",
  role: "current",
  name: { status: "reported", value: "Glucose", sourceIds: ["src_name"] },
  value: { status: "reported", value: "92", sourceIds: ["src_value"] },
  unit: { status: "reported", value: "mg/dL", sourceIds: ["src_unit"] },
  referenceRange: { status: "reported", value: "70-99", sourceIds: ["src_range"] },
  flag: { status: "missing" },
};
```

In another layout, the evidence may span multiple pages.

| Information | Source |
|---|---|
| Collection date | Page 1, report header |
| Test name | Page 3, result row |
| Result value | Page 3, result row |
| Units | Page 3, column heading |
| Reference interval | Page 4, accompanying note |

## Biomarkers and units

Keep the original observation text alongside parsed values. For example, the reported string `<0.15` has comparator `<` and numeric component `0.15`. Keep the comparator when displaying or calculating with decimal values. A qualitative result such as `Negative` needs no numeric component.

Use one or more established biomarker sources. Store the source and identifier alongside local mappings. Keep unmatched text available while a mapping is unresolved. See [biomarker identification](05-open-questions.md#1-biomarker-identification) for source and conversion choices.

A **reported result** is printed on the PDF, even when the laboratory labels it as calculated. Preserve its exact text, units, range, and source. Two reports can have different ranges for the same biomarker. Show the range belonging to each observation.

A **calculated biomarker** is derived by Small Talk. Keep its formula version, input result references, units, and output separate from the PDF observations. Link to the inputs and label the calculation. Never cite an app-derived number as a value printed on the PDF.

### Provider display units

Extract the printed units first. Derive standardized measurements separately with an established library or tested conversion code. Providers can choose preferred units and switch back to the original. Label converted values and keep the laboratory’s range paired with its original units. Where a conversion is unsupported or ambiguous, show the original.

## Chat evidence

For exact answers, resolve the result and evidence from the authorized thread’s client. Verify the source belongs to the cited result, report, and extraction version. Render a clickable page or row reference that opens the original PDF.

```ts
const citation = {
  resultId: "result_123",
  sourceIds: ["src_name", "src_value", "src_unit", "src_range"],
};
```

For the synthetic example, display **Glucose 92 mg/dL** with the reported interval **70-99 mg/dL** and a link to page 3. Never supply a generic range when a report omits one. State uncertainty instead of guessing. Label provider corrections and calculations separately. Keep functional nutrition interpretations distinct from laboratory facts and never present them as diagnoses or treatment plans.

## Provider corrections and history

Providers can correct extracted results within the selected client’s record. Keep the original extraction and its PDF evidence intact. Display the corrected value with its provider attribution and keep the reported value available separately.

Write the current correction and its history in one PostgreSQL transaction. A database trigger records the result and extraction version, changed field, previous value, new value, authenticated provider, and timestamp. A subsequent correction creates another entry. Reversing a correction also creates a new entry.

Protect history with privileges that deny direct changes and triggers that reject edits. Permit deletion through the owning record’s cascade. The application role cannot write history directly, truncate it, or disable the triggers. Define these protections in handwritten SQL migrations. Test that a failed history write rolls back the correction and that earlier entries survive reprocessing.

See [reprocessing questions](05-open-questions.md#2-extraction-consensus) for correction carryover. PDFs have no automatic expiry. See [initial limitations](03-limitations.md).

### Deletion and audit history

Providers can delete their own accounts. Admins can [manage and delete other providers](auth/01-design.md#managing-users). Preserve at least one administrator. Delete the identity through local Better Auth or hosted Neon Auth. Use foreign keys with `ON DELETE CASCADE` for owned application rows, including provider profiles, clients, context, reports, extraction versions, results, corrections, conversations, messages, and audit entries. Shared biomarker references survive. Deleting a client removes only that client’s dependent data.

Use database triggers for application write auditing. Correction history stays immutable while the parent exists. A cascade removes that history along with the parent. Triggers must allow these cascades and avoid recreating deleted data in the audit log.

Queue private file keys and owner IDs in the deletion transaction. Read that queue after the cascade commits. Remove the corresponding Blob files separately and handle failed removals. In-flight workflows must check that their owner still exists before saving results.

## Future white-label client portal

A provider could offer a branded page where a client signs in and asks questions about their own results. The existing client record would keep its `clientId`. An explicit, revocable access grant would link a verified account to that record and identify the reports available in the portal.

The page’s hostname or slug selects the provider’s branding. The server checks the signed-in account’s grant for that provider and client before loading any data. Knowing the page URL or matching an email address grants no access.

| Resource | Provider workspace | Proposed client portal |
|---|---|---|
| Lab history | Selected client’s reports | Only reports shared with the signed-in client |
| Conversations | Provider’s private threads for that client | Separate client threads with their own history |
| Source links | Authorized report pages and rows | Only evidence the client has permission to view |

The portal could reuse the same domain operations and PDF evidence. Give it a separate chat context and instructions appropriate for clients. Keep provider messages, notes, and tool history out of client prompts and search results. Recheck access when opening citations, including links from older messages.

See [portal and shared access questions](05-open-questions.md#white-label-portal-and-shared-access) for the access decisions.
