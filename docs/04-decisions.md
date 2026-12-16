# Decisions

This record covers settled choices for the internal demo. The [architecture](01-architecture.md) defines directory responsibilities, the [domain model](02-domain-model.md) defines behavior, and [limitations](03-limitations.md) define scope. Proposals belong in [open questions](05-open-questions.md).

## Provider workspace

| Decision | Rationale |
|---|---|
| Use synthetic data in a single internal deployment. | The demo showcases the provider workflow without real patient records. |
| Use [Neon Auth](sveltekit/03-authentication.md) for managed Better Auth with email and password. | Neon owns credentials and sessions. Admin approval gates registration without email delivery for the internal demo. |
| Allow a seeded identity on the local development server. | Developers can exercise real permission checks without signing in or running a webhook tunnel. |
| Allow one [account to hold admin and provider roles](sveltekit/03-authentication.md#hosted-administrator-access). | One sign-in supports invitation management and a personal client workspace. Each permission is checked independently. |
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
| Restrict extraction diagnostics to developers at `/admin`. | Providers review results and source evidence without managing model disagreements. |
| Version reprocessing and record provider corrections separately. | Earlier extractions and the history of amendments remain traceable. |
| Use established biomarker sources and retain original laboratory identifiers. | External mappings support comparisons without requiring a new catalog. |
| Preserve reported values, units, and ranges. Offer preferred display units separately. | Reference ranges can vary across observations of the same biomarker. |
| Label app calculations and interpretations separately from reported facts. | A computed value or interpretation must never appear to be a laboratory finding. |

## Chat

- Support multiple resumable threads per client. Keep each thread’s messages, tool references, and interactive citations together so the provider can return to the same evidence.
- Allow provider-added context. Preserve its origin so chat can distinguish it from PDF evidence.
- Use the AI SDK for interactive chat and the Workflow SDK for background analysis. Both use the same client authorization boundary.

## Engineering

- Use Bun’s built-in test runner across the repository so every directory shares one test API and one command, `bun test`.
- Share one root `package.json` across all directories so a single `bun install` bootstraps the project. Use one SvelteKit app on Vercel and one Neon database. Route all model calls through AI Gateway, including local development.
- Use client-scoped functions with Drizzle queries inside domain operations. Keep authorization, the query, and result mapping easy to follow in one focused file.
- Treat handwritten SQL as the schema source of truth. Apply it manually, then introspect the database to generate Drizzle definitions. Derive runtime-facing types from Zod schemas.
- Use PostgreSQL triggers for write auditing and immutable correction history. Cascade owned records on deletion and clean up private PDF storage separately.
