# Small Talk design system

Open [the sample report](http://localhost:5173/sample) to review the interface. The seeded client uses the same components after the provider access check.

## Visual language

Use [app.css](../../app/src/app.css) for the shared palette, typography, spacing and controls. Keep layout rules with the Svelte component that owns them.

| Element | Treatment |
|---|---|
| Navigation | Lemon rail, Oswald wordmark, Lucide outline icons |
| Workspace | Warm paper on a slightly darker canvas, thin borders, white result surfaces |
| Report heading | Uppercase Anton, with lab and collection date beneath |
| Reading and interaction | Inter for numbers, labels, forms and chat. Keep units adjacent to values. |
| Selection | Pale yellow fill and a pressed state. Gold marks the reference interval for every result. |
| Outliers | Directional arrow, status text and marker beyond the corresponding tick |

Fonts ship with the app. Load Lucide icons individually. Pair icon-only controls with accessible names and keep a visible keyboard focus indicator.

## Report and chat

[Report](../../app/src/lib/report/Report.svelte) owns the selection and panel state. [ResultCard](../../app/src/lib/report/ResultCard.svelte) and [ResultDetail](../../app/src/lib/report/ResultDetail.svelte) share the [range chart](../../app/src/lib/report/Range.svelte). Preserve the printed strings for display. Use numeric conversion only to position the marker and compare the value with its own interval.

On wide screens, place chat alongside the report. At 970 CSS pixels and below, open it on demand. At 700 pixels and below, move navigation to the top and stack the cards. At every width, keep the selected row and its units visible when switching between the report and chat.

## Sample boundaries

The eight [synthetic observations](../../app/src/lib/report/sample.ts) illustrate the layout. The highlighted row is a rendering of that data. It does not verify a PDF or replace the [reviewed Labcorp fixtures](../../fixtures/AGENTS.md).

Chat looks up sample rows locally. Notes and chat history last only while the page is open. The PDF control opens a local preview without uploading or parsing files. Use synthetic data only.
