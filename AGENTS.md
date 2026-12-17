# Small Talk

Small Talk is an internal demo for providers reviewing synthetic lab reports. Prioritize the [MVP hot paths](docs/06-hot-paths.md) in order. Open the selected client’s reports first and offer chat on demand. Keep the MVP to one SvelteKit deployment on Vercel and one hosted Neon database.

Use the [architecture](docs/01-architecture.md) for directory responsibilities and the [domain model](docs/02-domain-model.md) for behavior. Use [decisions](docs/04-decisions.md) for settled choices and [open questions](docs/05-open-questions.md) for unresolved ones. Respect the [MVP limitations](docs/03-limitations.md).

Follow the [production deployment guide](docs/sveltekit/07-deployment.md) for Vercel releases, private Blob storage and Neon migrations. If a PDF upload is saved but no workflow appears, [check the deployed queue](docs/sveltekit/07-deployment.md#verify-the-deployed-queue-before-promotion) and inspect the runtime logs. Check PDF.js worker packaging, the native canvas binary and the `undici` version used by the Workflow SDK even if the build passed.

## Git

- Leave changes uncommitted unless the user explicitly asks for a commit.
- Push only when the user explicitly asks for a push. A request to commit alone does not authorize pushing.

## Readability

**A new contributor should be able to follow an operation from authorization through the query to the return value in one focused file.**

- Prefix chat and research files, tests and feature directories in shared locations with `ai-`. Omit the extra prefix inside an `ai-` feature directory. Keep framework filenames intact and put the prefix after the sequence number in SQL migrations.
- Prefix AI-specific SQL objects with `ai_`, exported TypeScript functions and tool names with `ai` in camelCase, and endpoint resource names with `ai-`. Apply the route prefix once per path, after the client ID for client-scoped endpoints. Preserve shared APIs and framework-defined names.
- Use plain objects and named functions. Split unrelated operations before a file becomes difficult to scan. Avoid wrappers that only forward calls.
- Start source files with a short header explaining their role and how the next part of the operation uses their output. Introduce major sections with the decision they make and why it matters.
- Write comments in plain language for someone new to the subject. Explain unfamiliar terms where they first appear. Use a short example from a lab report when it makes a rule or edge case easier to understand. Let clear names explain routine steps.
- Explain non-obvious numeric cutoffs beside the code. Give the units, what the limit protects against, and a measured example when one is available. Distinguish estimates based on sample layouts from SDK requirements.
- Keep all dependencies and scripts in the single root `package.json`. Run Bun from the repository root. Use ordinary source directories without nested manifests, workspaces, or per-directory lockfiles. Write custom scripts in TypeScript under `scripts/`. Enable strict type checking.
- Define runtime contracts with the latest stable Zod and derive TypeScript types with `z.infer`. Keep shared contracts and database type aliases in `types/`.
- Use Prettier for formatting and TypeScript and `svelte-check` for static checks. Run the relevant checks defined in the root manifest.
- Use `bun test` for all tests. Import test helpers from `bun:test`. Do not add Vitest.

## Application boundaries

- Keep routes, UI, and HTTP handling in `app/`. Use Svelte 5 runes, SvelteKit server loads, form actions, server endpoints, and vanilla CSS. Keep credentials and database access server-side.
- Use the official Svelte MCP for Svelte development. Consult the installed SDK documentation and relevant Vercel and Neon MCP tools for framework and infrastructure work. Keep infrastructure tools out of the chat agent.
- Keep orchestration, prompts and model calls for each workflow together under `workflow/`. Keep agent definitions and tools with their owning workflow. Extract shared AI behavior into `workflow/ai-shared/` when multiple workflows need it. Use the Vercel Workflow SDK for ingestion and background analysis, and the Vercel AI SDK for streaming chat.
- Scripts and experiments may import workflow code. Keep workflow code independent of scripts, experiments and fixture data.
- Route all model calls through Vercel AI Gateway. Use the root `.env.local` for local secrets and Vercel OIDC on deployment. Keep `.env.example` free of credentials.

## Domain and storage

- Require a signed-in admin for [user management](docs/auth/01-design.md#managing-users). Preserve the last administrator. Use [Better Auth](docs/sveltekit/03-authentication.md) locally and managed Neon Auth on deployments. Restrict the loopback shortcut to the two seeded identities. Check provider access and client ownership in every mode.
- Use a client-scoped functional API in `domain/`. A provider manages many clients. Each client has one provider and an independent ID. Clients need no login.
- Write Drizzle queries inside domain operations. Keep connections and transaction infrastructure in `db/`. Keep application migrations and audit triggers out of the managed `neon_auth` schema. Database maintenance tools may access the database directly.
- Use checkout-local PostgreSQL 18 for development. Put its `initdb`, `pg_ctl` and `psql` on `PATH` before setup. Run `bun install`, `bun run db:setup`, then `bun run dev`. Setup creates `.env.local` from `.env.example` only if missing. Preserve existing local settings. Keep the dev server, workflow steps and local database commands on the same private socket even when hosted credentials are present. Never use `--hosted` for development. Keep `.postgres/` private and out of version control.
- Run `bun run db:check-migrations` after changing SQL or database setup. Keep the required GitHub check named `Migration dry run`. Test with disposable local PostgreSQL. Apply hosted migrations separately before deploying dependent code.
- Handwrite SQL in `migrations/`. Run `bun run db:migrate` manually, then `bun run db:pull` for Drizzle introspection. Commit the resulting schema in `generated/` alongside the SQL. Never hand-edit generated definitions or use Drizzle to generate, push, or apply migrations.
- Use PostgreSQL triggers for write auditing and immutable provider correction history. Preserve original extractions. On account deletion, cascade owned rows, including audit and correction history, and remove private Blob files separately.

## Lab evidence and chat

- Use `bun run fixtures:download-labcorp-samples` for reviewed public Labcorp samples. Follow the [fixture conventions](fixtures/AGENTS.md). Keep uploaded PDFs private. Notify providers of duplicates and continue processing.
- Keep the [PDF extraction workflow](docs/pdf-extraction-workflow/01-design.md) independent of the issuing laboratory. Name each workflow for its action and input. Use the same name for `workflow/<name>/`, `scripts/fixtures/<name>.ts`, and `fixtures:<name>`. Use `debug:<name>` for fixture diagnostics and `experiment:<name>` for scripts in `scripts/experiments/`. Scope local fixture runs under `outputs/<name>/<fixture-set>/<fixture-id>/<run-id>/`.
- Run three independently configured model slots concurrently per extraction window. Reconcile fields by original PDF page, then join related evidence across pages. Make retries idempotent and create a new version for provider-requested reprocessing.
- Preserve exact text, comparators, units, and each observation’s reference range. Mark missing, unreadable, or ambiguous fields explicitly. Never guess a value or substitute a generic range.
- Require 100% exact source-resolved fields and citations on reviewed fixture rows. Report unscored content separately. Never infer general accuracy from a passing sample.
- Keep unit conversions, app-calculated biomarkers, provider corrections, and interpretation distinct from reported facts. Let providers see original units. Use established biomarker sources. Never present interpretation as a diagnosis or treatment plan.
- Keep [admin extraction runs](docs/admin-extractions/01-design.md) separate from client records and standalone CLI runs. Use local files for development and private Vercel Blob in production.
- Every active user is a provider. Admins also have access to `/admin` and developer extraction diagnostics. Always enforce client ownership for admins. Providers can see uncertainty, correct results, and request reprocessing.
- Use a persistent coordinator with independent `WorkflowAgent` turns and research runs. Bind each resumable thread and its read-only tools to one authorized provider and client. Restore memory per thread. Load the [client overview](docs/ai/06-step-3-plan.md) for each main turn and use the same authorized reads for refreshes. Keep client data out of public searches. Render interactive citations for exact answers from verified PDF evidence, down to the page and row whenever possible.

## Repository documentation

- Keep exactly one `README.md` at the repository root. Put shared conventions in the root `AGENTS.md` and directory-specific guidance in each top-level project directory’s `AGENTS.md`.
- Keep the README short. Lead with a brief overview and local setup from a fresh clone. Link to `docs/` for design details.
- Update setup instructions in the same change as any change to prerequisites, environment variables, dependency installation, database setup, or startup. Keep `.env.example` in sync. Document only working commands, in execution order, and the local URL. Verify the steps from a clean checkout when they change.
- Treat the README and all `AGENTS.md` files as canonical references. Update the affected files in the same change whenever behavior, commands, structure, or conventions evolve.
- Describe how the project works and how to work in it. Never include meta commentary, conversation history, handoff notes, or implementation status. Omit descriptions of what is planned, in progress, or complete.
