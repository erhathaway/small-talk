# SvelteKit application

- Run Bun commands from the repository root. Configure SvelteKit and the Vercel adapter in `vite.config.ts`. Keep routes under `app/src/routes/` and public assets in `app/static/`.
- Use Svelte 5 runes and generated route types from `./$types`. Keep shared CSS in `app/src/app.css` and component styles scoped.
- Resolve identity in `hooks.server.ts`. Restrict [seeded identities](../docs/sveltekit/03-authentication.md#local-development) to explicit local development. Enforce permissions on every protected server operation. Keep real registration and sign-in separate from seeded sessions. Accept signed Neon credential events for provider registration.
- Restrict invitation history and approvals to administrators. Share the hosted registration URL without any email, token, or other personal data in the link.
- Authorize admin extraction loads, actions, streams and file downloads. Resolve SDK IDs and storage paths from app records. Allow only the documented files, and keep raw responses out of page data.
- Show the full PDF usage in run history and the selected run heading. Use only assigned pages for each report’s token and cost pills.
- Highlight each reported field using its own verified citation on the saved page image. Label approximate rows and leave the page unmarked when coordinates are unavailable.
- Start the shared PDF workflow with `workflow/api`. Subscribe to the selected run through its server-sent events endpoint. Group retries by page and reader, keeping one outcome per reading. Keep generated `.well-known/workflow/` routes out of Git.
- Keep the signed-out homepage and sign-in form independent of the workspace rail. Preserve role redirects and the pending account view at `/`.
- Follow the [design system](../docs/sveltekit/05-design-system.md). Keep synthetic design examples separate from reviewed PDF fixtures. Load client records in server code. Pass only the fields the page displays. Keep PDFs and credentials out of public assets and client bundles.
- Label sample data clearly. A reviewed PDF may contain unrelated cases, so never infer a client history from a filename or shared collection date.
- Use the [provider workspace](../docs/sveltekit/06-provider-reports.md) for uploads and client management. Share the result table and source drawer in `lib/extractions` with admin views. Project progress through the provider event schema before streaming it. Count each page and reader once across retries. Keep usage, issue logs and raw model replies out of provider page data and streams.
- Verify account deletion against the signed-in user. Match the management API project and branch with the database connection before deleting an identity. Never accept a target user ID from a form or delete a seeded identity through the local sign-in shortcut.
