# SvelteKit application

- Run Bun commands from the repository root. Configure SvelteKit and the Vercel adapter in `vite.config.ts`. Keep routes under `app/src/routes/` and public assets in `app/static/`.
- Use Svelte 5 runes and generated route types from `./$types`. Keep shared CSS in `app/src/app.css` and component styles scoped.
- Resolve identity in `hooks.server.ts`. Restrict [seeded identities](../docs/sveltekit/03-authentication.md#local-development) to explicit local development. Enforce permissions on every protected server operation. Keep real registration and sign-in separate from seeded sessions. Accept signed Neon credential events for provider registration.
- Restrict invitation history and approvals to administrators. Share the hosted registration URL without any email, token, or other personal data in the link.
- Keep the signed-out homepage and sign-in form independent of the workspace rail. Preserve role redirects and the pending account view at `/`.
- Follow the [design system](../docs/sveltekit/05-design-system.md). Keep synthetic design examples separate from reviewed PDF fixtures. Load client records in server code. Pass only the fields the page displays. Keep PDFs and credentials out of public assets and client bundles.
- Label sample data clearly. A reviewed PDF may contain unrelated cases, so never infer a client history from a filename or shared collection date.
