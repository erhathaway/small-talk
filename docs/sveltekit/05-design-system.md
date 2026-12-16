# Small Talk design system

Open [the sample report](http://localhost:5173/sample) to review the interface. Maya Chen in the [provider client index](http://localhost:5173/clients) links to this illustration separately from the [uploaded reports](06-provider-reports.md).

## Visual language

Use [app.css](../../app/src/app.css) for the shared palette, typography, spacing and controls. Keep layout rules with the Svelte component that owns them.

| Element | Treatment |
|---|---|
| Navigation | Lemon rail, Oswald wordmark and Lucide outline icons. Highlight the current section with soft cream and heavier text, without a border or shadow. Place Clients first, then group Users, Playground, Workflows, Storage, Database and GitHub under Admin for administrators. Use up-right arrows for the infrastructure shortcuts and the GitHub repository link. In local development, Storage and Database open dialogs with copyable paths. Hosted shortcuts open the corresponding dashboards in new tabs. |
| Workspace | Warm paper on a slightly darker canvas, thin borders, white result surfaces |
| Report heading | Uppercase Anton, with lab and collection date beneath |
| Reading and interaction | Inter for numbers, labels, forms and chat. Keep units adjacent to values. |
| Selection | Pale yellow fill and a pressed state. Gold marks the reference interval for every result. |
| Outliers | Directional arrow, status text and marker beyond the corresponding tick |

Fonts ship with the app. The root layout preloads the Latin fonts and links [fonts.css](../../app/src/fonts.css) separately so hydration leaves the font definitions in place. Vite sets Fontsource faces to `font-display: optional` so a slow download cannot move text after it appears.

Load Lucide icons individually. Pair icon-only controls with accessible names and keep a visible keyboard focus indicator.

## Client workspace

Center the name and short ID between the Clients link and the client actions. Use equal outer columns so the actions cannot shift the name. On narrow screens, put the identity below the controls. Center the tabs underneath and mark the active tab with a gold underline.

Use a compact grid for Overview. The gold band marks the printed interval and the dot marks the reading, stopping at the edges for extreme values. Keep the original text visible. Omit the plot for thresholds, qualitative readings and ranges without two clear numeric bounds.

## Homepage

The signed-out [homepage](http://localhost:5173/) uses a full-width composition without the workspace rail. Keep **View sample report** and **Sign in** visible above the illustration. Pair the headline with a brief description below the illustration. Stack them on phones.

The [distribution](../../app/src/lib/Distribution.svelte) uses translucent cobalt bars, a lemon circle and a charcoal interval marker on lightly textured ivory. CSS frames the artwork from the original print and crops the outer bars on narrow phones. The shapes are decorative and carry no patient data. Keep the heading and navigation as HTML.

## Sign in

Use the same print on [the sign-in page](http://localhost:5173/login). On wide screens, place the form beside the illustration. On phones, use a compact illustration above the form. Keep registration and sample report links available. A failed enhanced submission retains the email, clears the password and returns focus to the password field.

## Report and chat

[Report](../../app/src/lib/report/Report.svelte) owns the selection and panel state. [ResultCard](../../app/src/lib/report/ResultCard.svelte) and [ResultDetail](../../app/src/lib/report/ResultDetail.svelte) share the [range chart](../../app/src/lib/report/Range.svelte). Preserve the printed strings for display. Use numeric conversion only to position the marker and compare the value with its own interval.

On wide screens, place chat alongside the report. At 970 CSS pixels and below, open it on demand. At 700 pixels and below, move navigation to the top and stack the cards. At every width, keep the selected row and its units visible when switching between the report and chat.

## Sample boundaries

The eight [synthetic observations](../../app/src/lib/report/sample.ts) illustrate the layout. The highlighted row is a rendering of that data. It does not verify a PDF or replace the [reviewed Labcorp fixtures](../../fixtures/AGENTS.md).

Chat looks up sample rows locally. Notes and chat history last only while the page is open. The PDF control opens a local preview without uploading or parsing files. Use synthetic data only.
