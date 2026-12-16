# SQL migrations

Add numbered SQL files in lexical order. Never edit an applied migration. The runner manages the transaction, advisory lock, and checksums. Reference managed user IDs without changing Neon Auth tables. Update the introspection table list in `drizzle.config.ts` when adding tables.

Preserve document and client cascades, terminal extraction immutability and correction history. Queue private storage cleanup in the same transaction that removes an upload. Do not retain deleted client content in account-wide audit rows.
