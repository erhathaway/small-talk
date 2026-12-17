# Small Talk design system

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

Anchor **Ask Small Talk** at the bottom right with an ink background and lemon icon. Keep the report interactive behind the floating panel. Show the client name, conversation menu and minimize control in the header. Offer expansion on desktop and fit the panel to the visible viewport on phones.

Use a compact grid for Overview. The gold band marks the printed interval and the dot marks the reading, stopping at the edges for extreme values. Keep the original text visible. Omit the plot for thresholds, qualitative readings and ranges without two clear numeric bounds.

## Homepage

The signed-out [homepage](http://localhost:5173/) uses a full-width composition without the workspace rail. Keep **Sign in** visible above the illustration. Pair the headline with a brief description below the illustration. Stack them on phones.

The [distribution](../../app/src/lib/Distribution.svelte) uses translucent cobalt bars, a lemon circle and a charcoal interval marker on lightly textured ivory. CSS frames the artwork from the original print and crops the outer bars on narrow phones. The shapes are decorative and carry no patient data. Keep the heading and navigation as HTML.

## Sign in

Use the same print on [the sign-in page](http://localhost:5173/login). On wide screens, place the form beside the illustration. On phones, use a compact illustration above the form. Keep the registration link available. A failed enhanced submission retains the email, clears the password and returns focus to the password field.
