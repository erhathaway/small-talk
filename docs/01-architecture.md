# Architecture

Small Talk uses one Bun project, one SvelteKit deployment on Vercel, and one Neon database. Providers open a client’s lab reports first and use chat on demand. The [decision record](04-decisions.md) explains the product choices. See [limitations](03-limitations.md) for the internal demo’s boundaries.

## Repository layout

Run `bun install` and all project scripts from the repository root. The [root manifest](../package.json) owns every dependency and script. Top-level directories organize source code by responsibility. They share one dependency graph and a single root `bun.lock` when dependencies are present.

### Target layout

```text
small-talk/
├── .github/
│   └── CODEOWNERS
├── app/
│   ├── src/
│   │   ├── lib/
│   │   │   ├── components/
│   │   │   ├── server/
│   │   │   └── styles/
│   │   ├── routes/
│   │   ├── app.css
│   │   ├── app.html
│   │   └── hooks.server.ts
│   ├── static/
│   └── AGENTS.md
│
├── workflow/
│   ├── src/
│   │   ├── steps/
│   │   ├── parsers/
│   │   └── ingest-lab.ts
│   └── AGENTS.md
│
├── chat/
│   ├── src/
│   │   ├── tools/
│   │   ├── prompts/
│   │   └── agent.ts
│   └── AGENTS.md
│
├── ai/
│   ├── src/
│   │   ├── gateway.ts
│   │   ├── models.ts
│   │   └── index.ts
│   └── AGENTS.md
│
├── domain/
│   ├── src/
│   │   ├── providers/
│   │   ├── clients/
│   │   ├── lab-reports/
│   │   ├── lab-results/
│   │   ├── biomarkers/
│   │   ├── documents/
│   │   ├── conversations/
│   │   └── messages/
│   └── AGENTS.md
│
├── db/
│   ├── src/
│   │   └── client.ts
│   └── AGENTS.md
│
├── docs/
│   ├── 01-architecture.md
│   ├── 02-domain-model.md
│   ├── 03-limitations.md
│   ├── 04-decisions.md
│   ├── 05-open-questions.md
│   ├── 06-hot-paths.md
│   ├── sveltekit/
│   │   └── 01-scaffold.md
│   └── AGENTS.md
│
├── generated/
│   ├── schema.ts
│   ├── relations.ts
│   └── AGENTS.md
│
├── migrations/
│   ├── 0001_auth.sql
│   ├── 0002_labs.sql
│   ├── 0003_chat.sql
│   └── AGENTS.md
│
├── types/
│   ├── src/
│   │   ├── auth.ts
│   │   ├── labs.ts
│   │   ├── chat.ts
│   │   └── workflow.ts
│   └── AGENTS.md
│
├── scripts/
│   ├── download-labcorp-samples.ts
│   ├── download-labcorp-samples.test.ts
│   ├── migrate.ts
│   ├── introspect.ts
│   ├── seed.ts
│   └── AGENTS.md
│
├── fixtures/
│   ├── labcorp/
│   │   ├── samples.ts
│   │   ├── reports/
│   │   └── expected/
│   └── AGENTS.md
│
├── .env.example
├── .env.local       # Gitignored
├── .gitignore
├── .prettierrc
├── AGENTS.md
├── README.md
├── bun.lock
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## Application boundaries

```mermaid
flowchart TB
    Provider[Provider] --> App[SvelteKit]

    App --> Auth[Better Auth]
    App --> Storage[Private Blob Storage]
    App --> Workflow[Ingestion Workflow]
    App --> Chat[Chat Agent]

    Workflow --> Storage
    Workflow --> Parser[Lab Parser]
    Parser --> Extraction[AI Extraction]

    Chat --> Tools[Read-only Lab Tools]
    Chat --> AI[Shared AI configuration]
    Extraction --> AI
    AI --> Gateway[Vercel AI Gateway]

    Auth --> DB[(Neon Postgres)]
    App --> Domain[Domain operations]
    Workflow --> Domain
    Tools --> Domain
    Domain --> DB
```

| Directory | Responsibility |
|---|---|
| `app/` | SvelteKit routes, HTTP requests, sessions, and report and chat UI |
| `workflow/` | Durable ingestion, extraction consensus, and background analysis |
| `chat/` | Agent instructions, conversation behavior, read-only lab tools, and citation references |
| `ai/` | AI Gateway client, model selection, and provider routing for all model calls |
| `domain/` | Client-scoped authorization, business rules, Drizzle queries, and result mapping |
| `db/` | Database connections and transaction infrastructure |
| `generated/` | Introspected Drizzle schema and relations |
| `types/` | Zod contracts, inferred types, and database type aliases |

### Web application

Use Svelte 5 runes, component-scoped vanilla CSS, and global CSS custom properties. Use server load functions for initial data, form actions for mutations, and `+server.ts` endpoints for streaming and HTTP APIs. Keep server-only application code in server routes or `app/src/lib/server/`. SvelteKit 3 reads its settings from the Vite plugin in the [root configuration](../vite.config.ts). See the [application plan](sveltekit/01-scaffold.md) for the proposed UI phases.

Resolve [Better Auth sessions](https://better-auth.com/docs/integrations/svelte-kit) in `hooks.server.ts` and populate request locals explicitly. Verify permissions on the server. Only developers may access extraction diagnostics at `/admin`, including its actions and endpoints.

Store original PDFs in private Vercel Blob storage. Authorize downloads and citation links through the [provider and client scope](02-domain-model.md#providers-and-clients).

### Workflows and chat

Use the [Workflow SDK integration for SvelteKit](https://workflow-sdk.dev/docs/getting-started/sveltekit). Put orchestration in `"use workflow"` functions and external operations in `"use step"` functions. Pass opaque job and version IDs between steps where practical. Make writes idempotent within each [extraction version](02-domain-model.md#extraction-lifecycle).

Stream chat through the [Vercel AI SDK](https://ai-sdk.dev/docs/agents/building-agents). Bind read-only tools to the conversation’s client on the server. Route background analysis through the Workflow SDK. Keep infrastructure MCP tools outside the runtime agent.

### Domain access

The app, workflow, chat tools, and application scripts use `domain/` for data access and authorization. `db/` supplies the connection and transactions. Write Drizzle queries directly inside client-scoped functional domain operations. Better Auth's adapter and database maintenance tools access the database directly.

Keep authorization, query, and mapping together in a focused operation. See the [domain API examples](02-domain-model.md#domain-operations).

## Environment configuration

SvelteKit and Bun scripts share a gitignored root `.env.local`. The [root environment template](../.env.example) lists service-specific keys. The sample route reads only fixture metadata and requires no credentials. Validate required settings with Zod at each server entry point. Keep secrets server-side.

Use a development API key locally and Vercel OIDC for the internal deployment. The [AI Gateway credentials](https://vercel.com/docs/ai-gateway/authentication-and-byok) cover both chat and extraction. The three extraction slots select independent models. Keep prompts and tools in `workflow/` and `chat/`.

## Database changes

Handwritten SQL is the schema source of truth, including Better Auth tables, triggers, and constraints.

1. Write a numbered SQL migration in `migrations/`.
2. Run the TypeScript migration runner manually against the intended Neon database. Track migration checksums and application times and prevent concurrent runs.
3. Use [Drizzle introspection](https://orm.drizzle.team/docs/drizzle-kit-pull) to refresh `generated/`. Do not use Drizzle to generate, push, or apply migrations.
4. Check inferred types and commit the migration and regenerated definitions together.

```ts
// types/src/labs.ts
import type { labReports } from "../../generated/schema";

export type LabReport = typeof labReports.$inferSelect;
export type NewLabReport = typeof labReports.$inferInsert;
```

For runtime inputs, define schemas with the latest stable Zod and derive TypeScript types with [`z.infer`](https://zod.dev/basics). Keep row types distinct from [domain contracts](02-domain-model.md#field-contract).

### Proposed table map

| Table | Purpose |
|---|---|
| `users` | Better Auth login identities |
| `provider_invitations` | Admin-issued invitations required for provider registration |
| `providers` | Professional profiles keyed by the provider’s Better Auth user ID |
| `clients` | Client records managed by a provider, independent of login accounts |
| `client_context` | Optional typed client fields, provider-defined additions, and provenance |
| `sessions` | Authentication sessions |
| `accounts` | Authentication providers |
| `verifications` | Authentication verification records |
| `lab_reports` | Report metadata within a client document |
| `documents` | Original private PDFs, client, and uploading provider |
| `document_pages` | Page content and source positions |
| `extractions` | Versioned PDF processing runs, status, and coverage |
| `model_extractions` | Three independent model attempts per version |
| `collections` | Collection events within reports, including historical dates |
| `result_corrections` | Immutable provider correction history recorded by PostgreSQL triggers |
| `lab_results` | Observations from a particular extraction |
| `result_sources` | Field-level evidence across pages and rows |
| `extraction_issues` | Unresolved fields and extraction failures |
| `biomarkers` | References to established sources, with source identifiers |
| `biomarker_aliases` | Laboratory-specific names mapped to external identifiers |
| `calculated_biomarkers` | App-derived results with formula version and input references |
| `conversations` | Provider-private chats about one client |
| `messages` | Conversation history |
| `audit_events` | Database changes recorded by PostgreSQL triggers |

Align authentication table names with the Better Auth configuration. See [deletion and audit history](02-domain-model.md#deletion-and-audit-history) for cascade behavior.

## Development conventions

Use Bun for dependency management and strict TypeScript for application code and scripts. Use Prettier for formatting, with TypeScript and `svelte-check` for static checks. Document intent, assumptions, and edge cases. Keep shared guidelines in the [root instructions](../AGENTS.md).

Use the official Svelte MCP for Svelte development. Use Vercel, Neon, and GitHub integrations for infrastructure and repository work. Consult SDK documentation for the installed versions.

### Testing

Run `bun test` from the repository root. Use TypeScript test files and import helpers such as `test`, `expect`, and `describe` from `bun:test`. The same command covers all directories without a package script.

### Root commands

Use the [local setup instructions](../README.md#local-setup) for startup, checks, and production preview. The root `prepare` script generates route types on install. Run `bun run format` to apply Prettier to source and configuration files. Markdown and generated definitions are excluded.

### Proposed database and parser scripts

```bash
bun run db:migrate
bun run db:pull
bun run db:seed

bun run fixtures:parse
```

### Fixtures

Git tracks reviewed PDFs in `fixtures/labcorp/reports/` for offline replay. The [sample list](../fixtures/labcorp/samples.ts) pins each PDF’s SHA-256. New PDFs are ignored until explicitly staged. See [fixture commands](../README.md#labcorp-fixtures) for verification, recovery, and extension. Test IDs correspond to the sample links on Labcorp’s test pages, such as the [comprehensive metabolic panel](https://www.labcorp.com/tests/322000/metabolic-panel-14-comprehensive).

Some PDFs bundle separate sample cases. Use physical PDF page numbers even when printed page numbering restarts. The [metabolic panel checks](../fixtures/labcorp/expected/322000-comprehensive-metabolic-panel.json) cover selected rows only. Omitted fields and rows make no assertion about missing data.

On a checksum mismatch, inspect the local file and the publisher’s sample before updating the hash or expected rows. The downloader never overwrites an existing file.
