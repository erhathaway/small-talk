# SvelteKit application

- Run Bun commands from the repository root. Configure SvelteKit and the Vercel adapter in `vite.config.ts`. Keep routes under `app/src/routes/` and public assets in `app/static/`.
- Use Svelte 5 runes and generated route types from `./$types`. Keep shared CSS in `app/src/app.css` and component styles scoped.
- Load sample metadata in server code. Pass only the fields the page displays. Keep PDFs and credentials out of public assets and client bundles.
- Label sample data clearly. A reviewed PDF may contain unrelated cases, so never infer a client history from a filename or shared collection date.
