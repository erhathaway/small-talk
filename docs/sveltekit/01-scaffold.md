# SvelteKit application plan

Build the provider experience in seven focused changes. The [demo milestones](../06-hot-paths.md) define the journey through upload, exact result review, and chat. This proposal covers the SvelteKit side of that journey.

| Phase | Deliverable |
|---|---|
| 1 | Runnable SvelteKit scaffold and a server-rendered sample report list |
| 2 | Design system and application shell |
| 3 | Client selection, report list, and upload experience |
| 4 | Structured results and original PDF viewer |
| 5 | Interactive evidence navigation, corrections, and reprocessing |
| 6 | Chat, conversation switching, and interactive citations |
| 7 | Responsive layouts, accessibility, and loading, empty, and error states |

The scaffold runs independently of the visual direction and backend integrations. Phases 2–7 describe how the application expands from that foundation.

## Application boundaries

Keep page rendering, navigation, form handling, document viewing, and chat interactions in `app/`. Use server loads for initial data, form actions for mutations, and server endpoints for document content and streaming responses.

| Application responsibility | Separate build-out |
|---|---|
| Account screens and protected navigation | Better Auth sessions and invitation enforcement |
| Client selection, profile forms, and report views | Client-scoped domain operations, migrations, and persistence |
| File selection, upload feedback, and processing status | Private storage, workflow execution, and three-model extraction |
| Evidence links and result corrections | Source verification, biomarker mapping, and correction history |
| Conversation UI, streaming display, and citation navigation | Agent tools, AI Gateway configuration, and background analysis |

Use the [reviewed fixtures](../../fixtures/AGENTS.md) through a small server-only loader while developing the UI. Replace fixture reads with domain calls as integrations become available. Keep sample data explicitly labeled. Never show a successful upload, saved edit, or generated response when the corresponding operation did not run.

## 1. Runnable scaffold

### Set up the application

- Keep the single root `package.json` and `bun.lock`. Preserve the Labcorp downloader command and existing tests.
- Add Svelte 5, SvelteKit, Vite, the Svelte Vite plugin, and the Vercel adapter. Configure strict TypeScript, `svelte-check`, Prettier, and the Svelte Prettier plugin.
- Keep configuration at the repository root and use `app/src/` for SvelteKit source and `app/static/` for public assets. Keep the project root as the working directory for Bun and Vercel.
- Read local environment settings from the root `.env.local`. The fixture page must work without that file. Keep credentials server-side.

### Render a minimal report list

| File | Responsibility |
|---|---|
| `app/src/app.html` | Document shell, language, and viewport |
| `app/src/app.css` | Minimal vanilla CSS for readable text, spacing, and keyboard focus |
| `app/src/routes/+layout.svelte` | Import shared styles and render the active page |
| `app/src/routes/+page.server.ts` | Load a synthetic client and reviewed sample metadata on the server |
| `app/src/routes/+page.svelte` | Show the client, report name, and a clear sample label at `/` |
| `app/src/routes/+error.svelte` | Display a readable error and a way back to the report list |

Use the comprehensive metabolic panel entry in the [fixture manifest](../../fixtures/labcorp/samples.ts). Treat it as a demonstration of the report list. Keep PDF files outside public assets and keep unrelated cases separate. Avoid simulated uploads, fabricated extraction results, and inactive controls.

### Verify from a clean checkout

Run the following commands from the repository root.

| Command | Acceptance check |
|---|---|
| `bun install` | One install covers the app and existing scripts. |
| `bun run dev` | The sample list loads at `http://localhost:5173` without credentials. Reloading preserves the view. |
| `bun run check` | SvelteKit type generation and strict TypeScript and Svelte checks pass. |
| `bun run lint` | Prettier checks formatting. `bun run format` applies the same rules. |
| `bun test` | Existing offline tests pass with Bun’s test runner. |
| `bun run build` | The Vercel adapter produces a production build locally. |
| `bun run preview` | The built app serves the same sample list. |

Check the rendered page at desktop and mobile widths. Add `app/AGENTS.md` for local conventions and update the [root README](../../README.md) with verified setup commands and the local URL.

## 2. Design system and application shell

Use Svelte 5 runes and vanilla CSS. Define shared typography, spacing, colors, focus styles, and tabular numerals with CSS custom properties. Keep component-specific styles with each component. Introduce reusable buttons, inputs, tabs, and icon controls as screens need them. Lucide Svelte is the proposed icon library.

The proposed shell keeps the active client visible and gives providers quick access to client search, settings, and their account. Compare a collapsible client sidebar with a dedicated client list that leaves more space for reports. The visual identity and layout remain [open design choices](../05-open-questions.md#8-provider-workspace).

### Proposed application structure

Add directories as their screens and integrations become useful. Keep the single root manifest and the [repository layout](../01-architecture.md#repository-layout).

```text
app/src/
├── lib/
│   ├── components/
│   │   ├── ui/
│   │   ├── clients/
│   │   ├── reports/
│   │   ├── pdf/
│   │   └── chat/
│   ├── server/
│   └── styles/
├── routes/
│   ├── (auth)/
│   ├── (provider)/
│   │   ├── +layout.svelte
│   │   ├── clients/
│   │   │   └── [clientId]/
│   │   │       └── reports/
│   │   │           └── [reportId]/
│   │   └── settings/
│   ├── admin/
│   ├── +layout.svelte
│   ├── +page.server.ts
│   ├── +page.svelte
│   └── +error.svelte
├── app.css
├── app.d.ts
├── app.html
└── hooks.server.ts
```

## 3. Clients, reports, and uploads

- Search, select, and create clients. Keep descriptive fields optional and let providers add context.
- Open the selected client’s reports first. Use client and report IDs in routes so refresh and browser history restore the correct view.
- Keep the selected client’s name visible during file selection. Distinguish upload progress from extraction status. Show duplicate notices without blocking uploads.
- Reopen the client to verify the server returns the saved report and its current status. This check depends on storage, domain, and workflow integration.

## 4. Report and PDF review

Show report metadata, collection dates, and a searchable table of biomarkers, printed values, units, reference intervals, and laboratory flags. Distinguish current and historical observations. Preserve comparators, decimal precision, and uncertainty.

Use PDF.js as the proposed viewer for page navigation and zoom. Start with the [comprehensive metabolic panel PDF](../../fixtures/labcorp/reports/322000-comprehensive-metabolic-panel.pdf) and its [manually checked rows](../../fixtures/labcorp/expected/322000-comprehensive-metabolic-panel.json). Coverage is partial. The glucose results on pages 1 and 2 must remain separate cases unless their relationship is verified.

The proposed desktop layout pairs the results table with the original PDF. Test the available reading width with the actual sample before settling the layout.

## 5. Source navigation and corrections

- Select a result to open its source page. Highlight a row only when verified coordinates exist. Support separate sources for a value, unit, and reference interval.
- Let providers inspect the original value alongside an attributed correction. Save through the domain operation so the database records the amendment.
- Expose provider-requested reprocessing as a new extraction version. Reserve model disagreements and extraction diagnostics for the developer-only admin view.

## 6. Chat and citations

Open chat on demand from report review. Try switching the secondary pane between PDF and chat so the results stay visible. Keep conversation selection, the draft, and scroll position intact when inspecting a citation.

Support multiple resumable threads for one client. Stream responses from the chat integration and resolve citations to authorized evidence. Verify that a follow-up refers to the same result and that switching clients clears the prior client’s visible context. Keep exact facts distinct from functional nutrition interpretation.

## 7. Responsive behavior and accessibility

Check each screen at desktop and narrow widths as it is built. Finish with a keyboard-only walkthrough of the [three demo milestones](../06-hot-paths.md). Verify readable table headings, visible focus, focus restoration after viewing a source, and flags that remain understandable without color.

Exercise empty client and report lists, interrupted uploads, partial extractions, unavailable PDF pages, and interrupted chat streams. Each state should explain what happened and offer a relevant next action without losing the selected client or report.
