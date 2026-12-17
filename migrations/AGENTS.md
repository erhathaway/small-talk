# SQL migrations

Add numbered SQL files in lexical order. Never edit an applied migration. The runner manages the transaction, advisory lock, and checksums. Reference managed user IDs without changing Neon Auth tables. Update the introspection table list in `drizzle.config.ts` when adding tables.

Run `bun run db:check-migrations` against an up-to-date `origin/main`. Preserve existing migration filenames and bytes. The PR check uses disposable databases. Follow the [production procedure](../docs/sveltekit/07-deployment.md#production-migrations) for Neon.

Keep the last-admin guard effective for direct removals and cascading account deletions. Reference invitation issuers independently of current admin access. Keep administrative audit records free of passwords and session tokens.

Keep account deletion triggers usable by the restricted Auth connection. Pin the search path on owner-executed functions, restrict who can attach them and run the disposable Auth cascade check with both migration paths.

Prefix chat and research tables, SQL functions, triggers, indexes and named constraints with `ai_`. Keep common columns such as `id`, `provider_id` and `client_id` consistent with the existing schema.

Preserve document and client cascades, terminal extraction immutability and correction history. Queue private storage cleanup in the same transaction that removes an upload. Do not retain deleted client content in account-wide audit rows.

Keep the restrictive foreign key on `protected_accounts` independent of the last-admin guard. Configure protected UUIDs per database without embedding personal addresses in migrations.
