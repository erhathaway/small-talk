# Architecture

Small Talk uses one Bun project, one SvelteKit deployment on Vercel, and one hosted Neon database. Development uses a separate PostgreSQL cluster per checkout. Providers open a client’s lab reports first and use chat on demand. The [decision record](04-decisions.md) explains the product choices. See [limitations](03-limitations.md) for the internal demo’s boundaries.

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
│   │   │   ├── ai-chat/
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
│   ├── ai-conversation/
│   ├── ai-agent-turn/
│   ├── ai-research-question/
│   ├── ai-shared/
│   ├── extract-lab-results-from-pdf/
│   └── AGENTS.md
│
├── domain/
│   ├── ai-conversations.ts
│   ├── ai-research.ts
│   ├── src/
│   │   ├── providers/
│   │   ├── clients/
│   │   ├── lab-reports/
│   │   ├── lab-results/
│   │   ├── biomarkers/
│   │   └── documents/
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
│   ├── admin-extractions/
│   │   └── 01-design.md
│   ├── ai/
│   │   ├── 01-plan.md
│   │   ├── 02-implementation.md
│   │   ├── 03-limitations.md
│   │   ├── 04-architecture.md
│   │   ├── 05-alternatives.md
│   │   └── ideas/
│   ├── pdf-extraction-workflow/
│   │   └── 01-design.md
│   ├── sveltekit/
│   │   ├── 01-scaffold.md
│   │   └── 02-routing.md
│   └── AGENTS.md
│
├── generated/
│   ├── schema.ts
│   ├── relations.ts
│   └── AGENTS.md
│
├── migrations/
│   ├── 0001_providers.sql
│   ├── 0002_client_reports.sql
│   ├── 0003_private_storage.sql
│   ├── 0004_protect_extraction_deletion.sql
│   ├── 0005_administrators_are_providers.sql
│   ├── 0006_provider_onboarding.sql
│   ├── 0007_user_management.sql
│   ├── 0008_invitation_issuer_and_file_owners.sql
│   ├── 0009_ai-chat.sql
│   ├── 0010_ai-chat-failures.sql
│   ├── 0011_ai-research.sql
│   └── AGENTS.md
│
├── types/
│   ├── ai-conversations.ts
│   ├── ai-research.ts
│   └── AGENTS.md
├── scripts/
│   ├── fixtures/
│   │   ├── download-labcorp-samples.ts
│   │   ├── inspect-pdf-evidence.ts
│   │   └── extract-lab-results-from-pdf.ts
│   ├── experiments/
│   │   ├── inputs/
│   │   ├── completeness/
│   │   ├── images/
│   │   └── reconciliation/
│   ├── migrate.ts
│   ├── pull.ts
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
├── outputs/         # Gitignored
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

    App --> Auth[Local Better Auth or hosted Neon Auth]
    App --> Storage[Private Blob Storage]
    App --> Workflow[Ingestion Workflow]
    App --> Coordinator[Conversation coordinator]
    Coordinator --> Chat[Agent turn]
    Chat --> Research[Research question]
    Research -->|Outcome| Coordinator
    Research --> Gateway

    Workflow --> Storage
    Workflow --> Parser[Lab Parser]
    Parser --> Extraction[AI Extraction]

    Chat --> Tools[Read-only Lab Tools]
    Chat --> Gateway[Vercel AI Gateway]
    Extraction --> Gateway

    Auth --> DB[(Neon Postgres)]
    App --> Domain[Domain operations]
    Coordinator --> Domain
    Research --> Domain
    Chat --> Domain
    Workflow --> Domain
    Tools --> Domain
    Domain --> DB
```

| Directory | Responsibility |
|---|---|
| `app/` | SvelteKit routes, HTTP requests, sessions, and report and chat UI |
| `workflow/` | PDF extraction, conversation coordination, chat turns and independent research. Keep agents, prompts and tools with their workflows. See the [AI file layout](ai/04-architecture.md#workflow-file-layout). |
| `domain/` | Client-scoped authorization, business rules, Drizzle queries, and result mapping |
| `db/` | Database connections and transaction infrastructure |
| `generated/` | Introspected Drizzle schema and relations |
| `types/` | Zod contracts, inferred types, and database type aliases |

### Web application

Use Svelte 5 runes, component-scoped vanilla CSS, and global CSS custom properties. Use server load functions for initial data, form actions for mutations, and `+server.ts` endpoints for streaming and HTTP APIs. Keep server-only application code in server routes or `app/src/lib/server/`. SvelteKit 3 reads its settings from the Vite plugin in the [root configuration](../vite.config.ts). See the [application plan](sveltekit/01-scaffold.md) for the proposed UI phases.

Resolve [request identities](sveltekit/03-authentication.md) in `hooks.server.ts` and populate request locals explicitly. Verify permissions on the server. Only admins may access extraction diagnostics at `/admin`, including its actions and endpoints. See the [admin extraction design](admin-extractions/01-design.md) for starting and inspecting individual runs.

Use private Vercel Blob for hosted PDFs. The admin runner stores both run records and files in the private store using `BLOB_READ_WRITE_TOKEN`. In development, admin runs use `outputs/admin-extractions/` on the local filesystem. Authorize downloads and citation links through the [provider and client scope](02-domain-model.md#providers-and-clients).

### Workflows and chat

See the [AI chat plan](ai/01-plan.md) for conversation memory, streaming, independent research and notifications. See the [coordinator architecture](ai/04-architecture.md) for event delivery and recovery. Follow the [implementation guide](ai/02-implementation.md) for SDK integration patterns.

See the [PDF extraction design](pdf-extraction-workflow/01-design.md) for the directory layout, local runner, and consensus examples.

Use the [Workflow SDK integration for SvelteKit](https://workflow-sdk.dev/docs/getting-started/sveltekit). Put orchestration in `"use workflow"` functions and external operations in `"use step"` functions. Pass opaque job and version IDs between steps where practical. Make writes idempotent within each [extraction version](02-domain-model.md#extraction-lifecycle).

Use a persistent coordinator per active thread. Dispatch independent child workflows for replies and research. Stream each reply through the [Vercel AI SDK](https://ai-sdk.dev/docs/agents/building-agents). Bind read-only tools to the conversation’s client on the server. Route background analysis through the Workflow SDK. Keep infrastructure MCP tools outside the runtime agent.

### Domain access

The app, workflow, chat tools, and application scripts use `domain/` for data access and authorization. `db/` supplies the connection and transactions. Write Drizzle queries directly inside client-scoped functional domain operations. Neon Auth manages its own schema. Database maintenance tools may access the database directly.

Keep authorization, query, and mapping together in a focused operation. See the [domain API examples](02-domain-model.md#domain-operations).

## Environment configuration

Follow [database setup](sveltekit/03-authentication.md#database-setup) for local PostgreSQL and explicit hosted maintenance. SvelteKit and Bun scripts share a gitignored root `.env.local`. The [root environment template](../.env.example) lists service-specific keys. The sample route reads only fixture metadata and requires no credentials. Validate required settings with Zod at each server entry point. Keep secrets server-side.

Use a development API key locally and Vercel OIDC for the internal deployment. The [AI Gateway credentials](https://vercel.com/docs/ai-gateway/authentication-and-byok) cover both chat and extraction. Each extraction slot selects its model independently. The optional `AI_MODEL_VISUAL_REVIEW` selects a separate image reader and defaults to `openai/gpt-6.3-astra`. Keep extraction prompts and Gateway calls in `workflow/extract-lab-results-from-pdf/` and chat prompts and tools in `workflow/ai-agent-turn/`. Put research prompts and web search in `workflow/ai-research-question/`.

## Database changes

Handwritten SQL defines application tables, triggers, and constraints in `public`. Keep migrations and audit triggers scoped to the application schema. Include the managed user table in read-only introspection to resolve foreign keys. Neon Auth owns users, sessions, accounts, and verifications in `neon_auth`.

1. Write a numbered SQL migration in `migrations/`.
2. Run the TypeScript migration runner manually against the local database. Use `--hosted` only for an explicit Neon operation. Track migration checksums and application times and prevent concurrent runs.
3. Use [Drizzle introspection](https://orm.drizzle.team/docs/drizzle-kit-pull) to refresh `generated/`. Do not use Drizzle to generate, push, or apply migrations.
4. Check inferred types and commit the migration and regenerated definitions together.

```ts
// types/lab-report.ts
import type { labReports } from "../generated/schema";

export type LabReport = typeof labReports.$inferSelect;
export type NewLabReport = typeof labReports.$inferInsert;
```

For runtime inputs, define schemas with the latest stable Zod and derive TypeScript types with [`z.infer`](https://zod.dev/basics). Keep row types distinct from [domain contracts](02-domain-model.md#field-contract).

### Proposed table map

| Table | Purpose |
|---|---|
| `provider_invitations` | Admin approvals, requested permissions and direct account creation history |
| `administrators` | Additional administrative access for an existing provider |
| `providers` | Professional profiles keyed by the provider’s Better Auth user ID |
| `clients` | Client records managed by a provider, independent of login accounts |
| `client_context` | Optional typed client fields, provider-defined additions, and provenance |
| `lab_reports` | Report metadata within a client document |
| `documents` | Original private PDFs, client, and uploading provider |
| `document_pages` | Page content and source positions |
| `extractions` | Versioned PDF processing runs, status, and coverage |
| `model_extractions` | Model attempts by extraction version, window, and slot |
| `collections` | Collection events within reports, including historical dates |
| `result_corrections` | Immutable provider correction history recorded by PostgreSQL triggers |
| `lab_results` | Observations from a particular extraction |
| `result_sources` | Field-level evidence across pages and rows |
| `extraction_issues` | Unresolved fields and extraction failures |
| `biomarkers` | References to established sources, with source identifiers |
| `biomarker_aliases` | Laboratory-specific names mapped to external identifiers |
| `calculated_biomarkers` | App-derived results with formula version and input references |
| `ai_conversations` | Provider-private chats about one client |
| `ai_messages` | Conversation history |
| `ai_research_jobs` | Investigations, findings and notification state |
| `audit_events` | Database changes recorded by PostgreSQL triggers |

See [deletion and audit history](02-domain-model.md#deletion-and-audit-history) for cascade behavior.

## Development conventions

Use Bun for dependency management and strict TypeScript for application code and scripts. Use Prettier for formatting, with TypeScript and `svelte-check` for static checks. Document intent, assumptions, and edge cases. Keep shared guidelines in the [root instructions](../AGENTS.md).

Use the official Svelte MCP for Svelte development. Use Vercel, Neon, and GitHub integrations for infrastructure and repository work. Consult SDK documentation for the installed versions.

### Testing

Run `bun test` from the repository root. Use TypeScript test files and import helpers such as `test`, `expect`, and `describe` from `bun:test`. The same command covers all directories without a package script.

### Root commands

Use the [local setup instructions](../README.md#local-setup) for startup, checks, and production preview. The root `prepare` script generates route types on install. Run `bun run format` to apply Prettier to source and configuration files. Markdown and generated definitions are excluded.

### Local database commands

```bash
bun run db:setup
bun run db:pull
```

### Fixtures

Git tracks reviewed PDFs in `fixtures/labcorp/reports/` for offline replay. The [sample list](../fixtures/labcorp/samples.ts) pins each PDF’s SHA-256. New PDFs are ignored until explicitly staged. See [fixture commands](../README.md#managing-labcorp-fixtures) for verification, recovery, and extension. Test IDs correspond to the sample links on Labcorp’s test pages, such as the [comprehensive metabolic panel](https://www.labcorp.com/tests/322000/metabolic-panel-14-comprehensive).

Some PDFs bundle separate sample cases. Use physical PDF page numbers even when printed page numbering restarts. The [metabolic panel checks](../fixtures/labcorp/expected/322000-comprehensive-metabolic-panel.json) cover selected rows only. Omitted fields and rows make no assertion about missing data.

On a checksum mismatch, inspect the local file and the publisher’s sample before updating the hash or expected rows. The downloader never overwrites an existing file.
