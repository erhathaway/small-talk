# Declarative AI annotations in Svelte

**Proposal.** Make building an AI-interactive interface almost as straightforward as adding accessibility labels. Developers annotate the meaningful parts of components as they build them. The browser automatically describes what’s on the page, what’s in view and what the agent can do.

The [two workspace tools](../01-plan.md#4-the-two-browser-tools) stay the same across tabs. `aiGetCurrentPage` reads a snapshot and `aiShowOnPage` acts on the elements it describes. There is no separate inventory of every page to maintain, no queue of scroll events and no need to register new tools when the layout changes.

There are two uses of “annotation” here. A developer labels an element in Svelte so the agent can discover it. The agent can then add temporary visual markup to that element while explaining something to the provider.

## 1. What writing the UI would look like

For a simple element, supply a name.

```svelte
<h2 {@attach ai("Iron studies")}>Iron studies</h2>
```

For a section, add a description and tags when they help the agent find it.

```svelte
<section {@attach ai({
  id: "iron-studies",
  label: "Iron studies",
  description: "Results related to iron metabolism",
  tags: ["iron", "hematology"]
})}>
  …
</section>
```

For a navigation tab, identify the action that the existing link performs.

```svelte
<a
  href="?tab=overview"
  {@attach ai({
    label: "Overview",
    actions: ["navigate"]
  })}
>
  Overview
</a>
```

For a biomarker, annotate the row and the fields the agent can point to individually.

```svelte
<tr {@attach ai({
  id: row.id,
  label: row.name,
  type: "observation",
  tags: ["biomarker", "result"]
})}>
  <td {@attach ai("Name")}>{row.name}</td>
  <td {@attach ai("Value")}>{row.value}</td>
  <td {@attach ai("Unit")}>{row.unit}</td>
  <td {@attach ai("Reference range")}>{row.referenceRange}</td>
</tr>
```

In this example the enclosing report supplies the extraction version. A row ID alone is only unique within its extraction. On Overview, supply the version for each row because the same table can contain several versions.

That’s all the component author would need to do in most cases. The attachment handles registration, and the snapshot builder assembles the JSON.

## 2. What happens automatically

Every [Svelte attachment](https://svelte.dev/docs/svelte/@attach) registers its element with a browser-side registry shared within the active client workspace. Provide the registry through [typed context](https://svelte.dev/docs/svelte/context).

```mermaid
flowchart TD
    A[Svelte components] --> B[AI attachments]
    B --> C[Element registry]
    D[IntersectionObserver] --> C
    E[Focus and selection] --> C
    F[Navigation state] --> C
    G[Element properties] --> C
    C --> H[Page snapshot]
    H --> I[aiGetCurrentPage]
    I --> J[AI agent]
    J --> K[aiShowOnPage]
    K --> C
    C --> L[Navigation and interaction]
    C --> M[Visual annotations]
```

The registry tracks which elements exist, how they’re nested, which are visible, selected or focused, which actions are available and which visual annotations are active. Keep the DOM node and any action callbacks in the browser. Serialize only the description the agent needs.

When Svelte removes an element, the attachment cleans up its registration and stops observing the node. When reactive parameters change, refresh the registration. Read displayed text and control state when building the snapshot so a changed value doesn’t require the component to register itself again.

Use [IntersectionObserver](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API) to track intersection with the viewport or a scrolling panel. A row behind an open modal can still intersect the viewport. Account for hidden sections, inactive tabs and the active drawer when describing what the provider can interact with.

## 3. Automatically generated page payload

Imagine the provider has opened a report and scrolled to the iron panel. The agent calls `aiGetCurrentPage()` and receives a snapshot like this synthetic example.

```json
{
  "clientId": "cli_michael",
  "page": "Client workspace",
  "tab": "lab-history",
  "viewRevision": 184,
  "details": { "extractionVersionId": "v7" },
  "elements": [
    {
      "id": "e1",
      "label": "Overview",
      "role": "link",
      "visible": true,
      "actions": ["navigate"]
    },
    {
      "id": "e2",
      "label": "Lab history",
      "role": "link",
      "active": true,
      "visible": true
    },
    {
      "id": "e3",
      "label": "Iron studies",
      "type": "section",
      "tags": ["iron", "hematology"],
      "visible": true,
      "actions": ["reveal", "annotate"],
      "children": [
        {
          "id": "e4",
          "label": "Ferritin",
          "type": "observation",
          "key": "v7/ferritin-1",
          "visible": true,
          "selected": true,
          "actions": ["reveal", "annotate"],
          "children": [
            {
              "id": "e5",
              "label": "Value",
              "text": "32",
              "visible": true,
              "actions": ["annotate", "openSource"]
            },
            {
              "id": "e6",
              "label": "Unit",
              "text": "ng/mL",
              "visible": true,
              "actions": ["annotate"]
            },
            {
              "id": "e7",
              "label": "Reference range",
              "text": "30–400",
              "visible": true,
              "actions": ["annotate", "openSource"]
            }
          ]
        }
      ]
    }
  ]
}
```

This tree is a proposed compact representation of the [page snapshot](../01-plan.md#aigetcurrentpage). The agent can refer to individual elements by short identifiers like `e5`. Internally, each maps to a specific presentation of a stable target such as `v7/ferritin-1/value` and its current DOM node.

Keep short IDs local to a workspace instance. Never recycle an old ID for a different observation. Persist the domain reference in citations and conversation history. After a reload, find the new presentation by that reference. A stale command must never land on whichever row now happens to be fifth.

## 4. What we can infer from HTML

Developers should only supply information the application cannot reasonably infer.

| Information | Source |
|---|---|
| Label | Explicit AI label, accessible name, associated label or concise text |
| Role | Native element semantics and ARIA role |
| Displayed value | Rendered field text or an explicitly exposed value |
| Hierarchy | Nearest annotated ancestor, skipping layout wrappers |
| Visibility | Viewport intersection and component state |
| Disabled | Native disabled state and `aria-disabled` |
| Selected or current | `aria-selected`, `aria-current`, checked state or workspace selection |
| Expanded | `aria-expanded` or native open state |
| Focus | Active element and last meaningful focus before opening chat |
| Position | Browser geometry at the moment of presentation |
| Navigation | Registered links to tabs in the current client workspace |
| Available interactions | Element type, declared actions and current state |

A deliberately annotated source button could be as simple as:

```svelte
<button type="button" {@attach ai()} onclick={openSource}>
  View original PDF
</button>
```

The browser could describe it as:

```json
{
  "id": "e15",
  "role": "button",
  "label": "View original PDF",
  "visible": true,
  "disabled": false,
  "actions": ["activate", "annotate", "reveal"]
}
```

Only expose interactions on deliberately annotated presentation controls. A button inside a registered section does not inherit permission to activate. Keep edits, uploads, correction forms and account deletion outside this vocabulary. An unavailable source can still be described without offering `openSource`.

Use ordinary accessible HTML even when an AI label is present. Keep text extraction local to the registered field. Reading an entire section’s text would duplicate child values and could include unregistered controls, drafts or unrelated content.

## 5. A standard annotation vocabulary

Support three levels of annotation. Most UI elements should only need the first two.

```svelte
<button type="button" {@attach ai()}>Open report</button>

<section {@attach ai("Metabolic panel")}>…</section>

<section {@attach ai({
  label: "Metabolic panel",
  description: "Comprehensive metabolic panel",
  type: "lab-panel",
  tags: ["metabolism", "kidney", "liver"]
})}>
  …
</section>
```

The proposed object form accepts these fields. Use a shared Zod contract for serializable metadata and infer its TypeScript type.

```ts
const AIElementSchema = z.object({
  id: z.string().optional(),
  label: z.string().optional(),
  description: z.string().optional(),
  type: z.string().optional(),
  tags: z.array(z.string()).optional(),
  value: z.json().optional(),
  actions: z.array(z.enum([
    "navigate", "activate", "openSource", "reveal", "annotate"
  ])).optional(),
});

type AIElement = z.infer<typeof AIElementSchema>;
```

Reusable helpers can fill in the details for common domain elements.

```svelte
<section {@attach ai.panel(panel)}>
  <table>
    <tbody>
      <tr {@attach ai.observation(row)}>
        <td {@attach ai.field(row, "referenceRange")}>
          {row.referenceRange}
        </td>
      </tr>
    </tbody>
  </table>
</section>
```

[RunResults.svelte](../../../app/src/lib/extractions/RunResults.svelte) renders individual fields through a shared `cell` snippet. Registering the observation and using the field helper there would cover most of the report table. Distinguish the page shortcut from the displayed value when both open the same evidence. Only register targets inside the provider workspace because the admin extraction viewer also uses this component.

## 6. Interacting through the same vocabulary

The following examples explore a compact action form for [aiShowOnPage](../01-plan.md#aishowonpage). The browser resolves the target within the originating client, tab instance, thread and expected view revision. Those checks apply to every example.

**Highlight a result**

```json
{ "action": "highlight", "target": "e5", "durationMs": 8000 }
```

**Point to a reference range**

```json
{
  "action": "pointer",
  "target": "e7",
  "text": "This is the laboratory’s reference interval."
}
```

**Change tabs**

```json
{ "action": "navigate", "target": "e1" }
```

**Scroll to a section**

```json
{ "action": "reveal", "target": "e3" }
```

**Connect two fields**

```json
{ "action": "connect", "from": "e5", "to": "e7", "appearance": "arrow" }
```

**Perform a coordinated sequence**

```json
{
  "actions": [
    { "action": "reveal", "target": "e4" },
    { "action": "outline", "target": "e5" },
    {
      "action": "pointer",
      "target": "e7",
      "text": "Compare the result with this interval."
    }
  ]
}
```

The `annotate` capability covers highlights, outlines, notes, arrows and a visual cursor. Connecting two fields requires both endpoints to support markup. The browser calculates positions, animates the pointer, handles fade timers and lets the provider dismiss the overlay. The visual cursor never moves the real pointer.

Return the actual outcome and an updated snapshot when the action materially changes the page. This can save another call to `aiGetCurrentPage`. If navigation unmounts the old targets, use the new snapshot for subsequent commands. Report stale or unavailable targets instead of guessing. For a sequence, identify which actions succeeded before a failure.

## 7. What happens when we redesign the application?

Suppose we change our biomarker table into a collection of cards.

**Before**

```svelte
<tr {@attach ai.observation(row)}>
  <td {@attach ai.field(row, "value")}>
    {row.value}
  </td>
</tr>
```

**After**

```svelte
<article {@attach ai.observation(row)}>
  <strong {@attach ai.field(row, "value")}>
    {row.value}
  </strong>
</article>
```

The observation and its value retain their semantic identity. The browser discovers the new layout at runtime. The same principle applies to CSS changes, component wrappers, responsive breakpoints, drawers becoming dialogs and changes in navigation presentation.

The component author maintains the labels and the connection to the underlying data. The model needs no selector, pixel coordinate or instructions about the new component structure.

## 8. What exists and what’s visible

Give `aiGetCurrentPage` optional arguments to keep hundreds of lab results out of the model context when the provider only wants to discuss a single row.

| Proposed request | Response |
|---|---|
| `aiGetCurrentPage()` | Page structure, navigation, selection and visible details |
| `aiGetCurrentPage({ scope: "visible" })` | Visible targets with enough parent context to identify them |
| `aiGetCurrentPage({ scope: "page" })` | All registered elements on the current page, including off-screen targets |
| `aiGetCurrentPage({ scope: "selection" })` | Current selection and surrounding context |
| `aiGetCurrentPage({ target: "e4" })` | Detailed description of one element and its children |
| `aiGetCurrentPage({ tags: ["iron"] })` | Matching registered elements and their context |
| `aiGetCurrentPage({ scope: "page", depth: 1 })` | Top-level targets without expanding their descendants |

An unmounted element cannot register itself. For collapsed sections, virtualized tables or other tabs, the parent can expose a summary and a way to reveal the contents. If a snapshot is shortened, say what was omitted. A result missing from the viewport can still exist in the report.

Use domain tools for exhaustive historical queries and exact source verification. The displayed value may use a preferred unit or incorporate a provider correction. Keep the verified PDF reference separate from the screen description.

## 9. AI inspection mode for development

A developer overlay could visualize exactly what the agent sees.

```text
┌──────────────────────────────────────────────┐
│ [e1] Overview   [e2] Lab history             │
│                                              │
│ ┌─ [e3] Iron studies ──────────────────────┐ │
│ │                                          │ │
│ │ [e4] Ferritin                            │ │
│ │ [e5] 32    [e6] ng/mL    [e7] 30–400     │ │
│ │                                          │ │
│ │ [e8] Hemoglobin                          │ │
│ │ [e9] 14.2  [e10] g/dL    [e11] 13–17     │ │
│ └──────────────────────────────────────────┘ │
└──────────────────────────────────────────────┘
```

Use synthetic values. Display the live JSON snapshot, registered elements, current visibility, available actions and active annotations. Flag missing labels, duplicate target keys in the same presentation and ambiguous labels that lack enough parent context. Allow developers to simulate agent commands through the same dispatcher.

The inspector can exercise the entire browser interaction system without making a model call. Keep the inspector itself out of the snapshot.

## 10. Proposed organization

```text
app/src/lib/ai/
├── workspace.svelte.ts
├── attachment.ts
├── snapshot.ts
├── commands.ts
├── Annotations.svelte
└── Inspector.svelte

ai/tools/
├── get-current-page.ts
└── show-on-page.ts

types/
└── ai-workspace.ts
```

Keep the workspace state, DOM references and interaction handlers in the browser. The agent owns tool descriptions and the shared contracts describe what crosses the boundary. Keep related operations together when a separate file would only forward a call.

## 11. How to test the idea

Start with the existing report table, one tab link and the source drawer. Test the following with synthetic reports in the inspector.

1. Compare the registered tree to the visible rows. Scroll the results panel, open the drawer and check which targets remain interactive.
2. Select two results, open chat and confirm the selection survives the focus change. Check that an off-screen selection remains identifiable.
3. Render the same result as a table row and a card. Reveal the value and open the same PDF citation in both layouts without changing either tool.
4. Put ferritin on two collection dates and reprocess a PDF. Try an old command after switching versions. Verify it cannot highlight the wrong reading.
5. Navigate away and back repeatedly. Check that detached elements, observers and timers are released. Replaying a completed call must not repeat navigation.
6. Compare the default snapshot with the full page on a long report. Check that the default includes enough context to identify a visible value without repeating the whole report.
