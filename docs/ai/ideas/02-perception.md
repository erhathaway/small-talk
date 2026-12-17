# Perception and browser tools

**Idea only.** A provider could ask “What about this one?” while inspecting a result. The agent would read the workspace on demand. The [initial chat plan](../01-plan.md) works without access to the current screen.

The agent and the provider share the same interactive workspace. The provider communicates through language, selection, navigation and interaction. The agent communicates through language, navigation, spatial relationships and visual emphasis.

## 1. What the provider means

Keep the report mounted and usable while chat is open. Capture the selection and extraction version when the provider sends a question. The provider can scroll while the model is thinking. Resolve exact fields through the authorized report and cite the original PDF.

If the provider asks “Compare these” with two rows selected, use those exact observations. If several rows are visible and none is selected, ask which ones they mean. Visibility is a clue. It cannot settle an ambiguous reference.

A provider asking “Show me” could use [visual annotations](03-annotation.md) and [navigation](04-navigation.md). Perception alone can answer a question without changing the page.

## 2. A standard vocabulary for the screen

Explore [declarative AI annotations in Svelte](01-declarative-annotations.md) for automatic page snapshots, discoverable actions and a developer inspector.

Every meaningful element should have an address. Use the same address for page inspection, navigation, selection, annotations and the link from chat to a result. The browser owns DOM nodes, scrolling, geometry and responsive layout. The agent works with structured data.

A name such as “ferritin” can appear in multiple reports, on several collection dates and in several readings of the same PDF. An observation ID is unique only within its extraction. Include the extraction version with every observation, including individual entries on Overview where several versions can appear together.

### Proposed target contract

| Kind | Identity | Example use |
|---|---|---|
| Tab | Workspace tab key | Open Overview, Lab history or Client details |
| Section | Tab and stable section key, plus version where applicable | Scroll to the report results |
| Observation | Extraction version and observation ID | Reveal the row for one collection |
| Field | Observation address and field key | Outline the value, unit or reference range |
| Evidence | Version, observation, field and verified source ID | Open the source drawer at the saved page and location |

Each registered target supplies a stable key, kind, human-readable label and parent key where useful. Observation and field targets carry their domain identity separately from the key. A target may have several presentations. Prefer the one in the requested tab. A PDF citation retains the underlying evidence identity even when no corresponding element is mounted.

Use a Svelte 5 reactive workspace object scoped to the client component tree with [typed context](https://svelte.dev/docs/svelte/context). Register an element with a [Svelte attachment](https://svelte.dev/docs/svelte/@attach) and unregister it on teardown. Track viewport intersection locally. Use the existing tab and version URL state for navigation. Clear registrations and temporary markup when the workspace changes clients.

## 3. The two browser tools

Give the agent two fixed browser tools. `aiGetCurrentPage` describes what the provider is looking at. `aiShowOnPage` changes what the provider sees for the same client. Both are available on every workspace tab. No tool permission settings, approval prompts, dynamic tool lists or per-tab agents.

Keep the existing [provider and client scope](../../02-domain-model.md#providers-and-clients). The session identifies the provider and the thread identifies the client. Browser tools change presentation only. Read-only lab tools retrieve evidence through the domain. Neither browser tool edits a result, uploads a file or changes clients.

These are proposed wire examples using synthetic identifiers. Define shared Zod schemas in `types/` and derive the TypeScript types with `z.infer`. Keep the tool definitions in `workflow/ai-agent-turn/tools/` and browser execution in `app/`.

### aiGetCurrentPage

Return a compact JSON description of the client, active tab, tab-specific details, meaningful visible elements and selections. Include enough information to interpret “this” and “these” even when opening chat has moved keyboard focus to the composer.

```json
{
  "clientId": "cli_michael",
  "viewRevision": 18,
  "tab": "lab-history",
  "tabs": ["overview", "lab-history", "details"],
  "details": {
    "extractionVersionId": "v7",
    "reportIndex": 0,
    "openPanel": null,
    "filters": [],
    "sections": ["reports", "results"]
  },
  "selected": ["v7/glucose-1"],
  "focused": "v7/glucose-1/value",
  "visible": [
    {
      "key": "v7/glucose-1",
      "kind": "observation",
      "extractionVersionId": "v7",
      "observationId": "glucose-1",
      "label": "Glucose",
      "fields": {
        "value": "92",
        "unit": "mg/dL",
        "referenceRange": "70-99"
      }
    }
  ],
  "annotations": []
}
```

| Tab or panel | Useful details |
|---|---|
| Overview | Visible groups, collection dates, selected observations and their source versions |
| Lab history | Selected upload, version, report, collection date, visible results, active filters and expanded groups |
| Client details | Visible saved profile fields, their labels and provider-supplied context |
| Source drawer | Open version, source, PDF page, highlighted field and whether the location is approximate |

Return the current selection even if it is off screen. Distinguish an empty selection from a hidden row. Keep full report history, hidden form values, unsaved edits, raw HTML and PDF bytes out of the snapshot. Use the existing domain operations for off-screen lab data.

Send a small reference to the active report and selection with the provider’s message. Call `aiGetCurrentPage` when the agent needs a fresh view or richer detail. This preserves what “this” meant at send time and avoids an extra round trip for questions that already identify a result. Scrolling, hovering and changing focus update browser state locally without waking the model.

### aiShowOnPage

This optional companion would let the agent [navigate within the active client](04-navigation.md) and [mark up a target](03-annotation.md). Both actions share a single tool. The navigation proposal includes the combined request and response.

## 4. Browser tool exchange

```mermaid
sequenceDiagram
    participant P as Provider
    participant B as Svelte Chat
    participant S as SvelteKit and AI SDK
    participant D as Client reports
    P->>B: Show me the range for this result
    B->>S: New message and selected observation
    S->>D: Resolve exact fields and evidence
    D-->>S: Reported result and source references
    S-->>B: Stream aiShowOnPage tool call
    B->>B: Reveal row and position pointer
    B->>S: Tool result with matching call ID
    S-->>B: Stream explanation and citation
```

Use [AI SDK client tools](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-tool-usage) without a server-side `execute` function. Handle `onToolCall` in the browser and return `addToolOutput` with the original call ID. Configure `sendAutomaticallyWhen` to continue once the required browser outputs are ready. Guard against repeated failed actions and cap continuations across requests as well as model steps within a request.

The first response stream ends before the follow-up request starts. The provider experiences one exchange. If a tool needs the results of another, issue them in order or combine the presentation changes in one call. A socket cannot insert a tool result into a model generation already in progress.

No separate view-update endpoint, command acknowledgment endpoint or provider-wide notification stream is needed for the two tools. A browser tool result is the acknowledgment. For a purely temporary effect with no feedback requirement, [transient data parts](https://ai-sdk.dev/docs/ai-sdk-ui/streaming-data) are an alternative. Keep one path for markup until a second one has a concrete benefit.

### Memory and interrupted actions

Keep perceptual memory in the current browser workspace. Visible rows, a selected chart point and open panels can change independently of conversation history.

Validate stored and incoming parts with `validateUIMessages` and the tool and data schemas. Load server-owned history and merge only the new provider input or the expected browser result. Match tool name, thread and outstanding call ID. Retain the relevant selection and outcome without copying the full visible page into every message. Restore historical tool calls as history. Never replay a navigation or start an old tooltip timer when reopening a thread.

- Use `prepareStep` when additional context is needed between model calls. A fresh view comes from the browser. A server callback cannot directly inspect a browser tab. Keep ordinary scrolling out of model calls and workflow history.
- Deduplicate browser effects by tool call ID. If the tab closes before replying, preserve the question and mark the interaction interrupted. On return, reacquire the view before attempting a new action. A missing acknowledgment is never proof of success.

A client-side tool without an executor ends the current reasoning loop with an unresolved call. Supply its result in the next request. Persisting the run ID alone does not continue the reasoning loop.

## 5. How to test the idea

1. Inspect Overview, Lab history, Client details and the PDF drawer. Verify the snapshot distinguishes selected, focused and visible targets. Switching tabs updates the view without generating chat messages.
2. Show the same biomarker on two dates. Select one, ask “What about this one?” and scroll before the answer arrives. Verify the answer and citation retain the intended date and version.
3. Resume a thread after refresh. Confirm old tool calls do not move the page. Switch clients while a call is outstanding and verify isolation.
