# Decisions

This record covers settled choices for the internal demo. The [architecture](01-architecture.md) defines directory responsibilities, the [domain model](02-domain-model.md) defines behavior, and [limitations](03-limitations.md) define scope. Proposals belong in [open questions](05-open-questions.md).

## Releases

Require a [migration dry run](sveltekit/07-deployment.md#required-pr-migration-check) to pass before merging a pull request into `main`. Run the SQL on disposable PostgreSQL with synthetic data and no production credentials. Applying SQL to Neon is a separate release operation.

## Provider workspace

| Decision | Rationale |
|---|---|
| Use synthetic data in a single internal deployment. | The demo showcases the provider workflow without real patient records. |
| Use [managed Neon Auth](sveltekit/03-authentication.md) for production and preview deployments. | Neon owns credentials and sessions. Admin approval gates registration without email delivery for the internal demo. |
| Offer [email approval and admin-created accounts](auth/01-design.md) for the internal demo. | A provider can register or receive credentials directly. An admin-set password can remain in use. Password managers handle generation. |
| Include [self-hosted Better Auth](auth/01-design.md#development-bootstrap) in local development setup only. | Developers can test password sign-in against checkout-local PostgreSQL without a Neon account or a second server. |
| Seed [two predictable local logins](auth/01-design.md#local-demo-credentials), one for each permission level. | Developers can test both roles without sharing private credentials or resetting passwords during setup. |
| Keep the [local bypass](auth/01-design.md#keep-the-bypass-removable) enabled by default and limited to the two seeded identities. Require a real session for account creation and management. | Developers can preview both permission levels quickly and test onboarding through the same authentication flow a new provider uses. |
| Give [admins](sveltekit/03-authentication.md#hosted-administrator-access) the provider workspace plus administrative permissions. | One user ID owns the clients. Admin access adds [user management](auth/01-design.md#managing-users) and extraction diagnostics. Keep at least one administrator. |
| Assign each client to one provider. Keep the client ID independent of login accounts. | Providers can review a client’s history without creating credentials for them. |
| Open reports first and offer chat on demand. | The provider can inspect a source, ask a question, and return to the same report. |
| Use [client-scoped URLs](sveltekit/02-routing.md) with a separate global `/admin` area. | The session identifies the provider. Client links stay independent of provider and organization membership. |
| Make all descriptive client fields optional and support custom fields. | Providers can start with a PDF and add context as needed. |
| Let providers delete their accounts and owned data. | Ownership determines the scope of deletion. |

## Lab review

| Decision | Rationale |
|---|---|
| Keep PDF extraction independent of the issuing laboratory. Start with Labcorp fixtures and allow multiple reports and collection dates per file. | The same workflow can handle different layouts and historical observations. |
| Notify the provider of duplicate uploads and continue processing. | Providers retain control over which uploads to keep. |
| Use three concurrent model slots per [PDF window](pdf-extraction-workflow/02-decisions.md). Reconcile fields per page before joining pages. | Disagreements can be isolated without discarding unrelated results. |
| Require granular PDF evidence and show uncertainty. | A provider can verify a value, unit, or reference interval at its source. |
| Restrict extraction diagnostics to admins at `/admin`. | Providers review results and source evidence without managing model disagreements. |
| Version reprocessing and record provider corrections separately. | Earlier extractions and the history of amendments remain traceable. |
| Use established biomarker sources and retain original laboratory identifiers. | External mappings support comparisons without requiring a new catalog. |
| Preserve reported values, units, and ranges. Offer preferred display units separately. | Reference ranges can vary across observations of the same biomarker. |
| Label app calculations and interpretations separately from reported facts. | A computed value or interpretation must never appear to be a laboratory finding. |

## Chat

- Scope the [initial AI work](ai/01-plan.md) to conversation, research and notifications. Perception, visual annotation and agent-directed navigation are exploratory ideas.
- Follow the [AI development hot path](ai/01-plan.md#development-hot-path) in order. Start with client-scoped chat, add asynchronous research on public topics, then expose read-only client and lab tools to the main agent.
- Load the [client overview](ai/06-step-3-plan.md) on every main agent turn, including research follow-ups. Include full notes, optional profile fields and all uploaded lab metadata. Allow explicit refreshes. Retrieve measurements on demand and limit web research to generalized context.
- Compare reports within one client by collection date. Compute changes in TypeScript and attach verified field references to each reading. Keep visual PDF inspection read-only.
- Support multiple resumable threads per client. Keep each thread’s messages, tool references, and interactive citations together so the provider can return to the same evidence.
- Allow provider-added context. Preserve its origin so chat can distinguish it from PDF evidence.
- Choose [a coordinator with child turns](ai/04-architecture.md) over the [other execution patterns](ai/05-alternatives.md) from the first exchange. Keep the inbox responsive to research while each reply has its own stream and cancellation boundary. Validate each end-to-end increment before extending it.
- [Organize AI code by workflow](ai/04-architecture.md#workflow-file-layout). Introduce `workflow/ai-shared/` for behavior reused across workflows. Add a workflow only when an operation needs an independent lifetime, recovery or cancellation.
- Use `WorkflowAgent` from the first interactive reply and for independent research. Keep conversation identity and history in Postgres across workflow runs. Both use the same client authorization boundary.
- Apply the same progress and recovery policy to chat tools and background work. The assistant can retry a transient failure up to three times per objective when another attempt is likely to help. Keep the original input, reuse successes and report unresolved gaps.
- Let the main assistant acknowledge useful findings as they arrive. When every search for a question has succeeded or failed, post a single sourced answer explaining any gaps. Keep card summaries separate from the conversation.
- Use GPT-6.3 Astra through Vercel AI Gateway for interactive chat and enable web search for [research subagents](ai/01-plan.md#research-subagents). Keep published evidence distinct from the client’s reported results.

## Engineering

- Use Bun’s built-in test runner across the repository so every directory shares one test API and one command, `bun test`.
- Share one root `package.json` across all directories so a single `bun install` bootstraps the project. Use one SvelteKit app on Vercel and one hosted Neon database. Use checkout-local PostgreSQL for development. Route all model calls through AI Gateway, including local development.
- Use client-scoped functions with Drizzle queries inside domain operations. Keep authorization, the query, and result mapping easy to follow in one focused file.
- Treat handwritten SQL as the schema source of truth. Apply it manually, then introspect the database to generate Drizzle definitions. Derive runtime-facing types from Zod schemas.
- Use PostgreSQL triggers for write auditing and immutable correction history. Cascade owned records on deletion and clean up private PDF storage separately.
