# Database connections

Keep the Postgres pool and transaction infrastructure here. The dev server and local scripts use the private socket from `local.ts`. On Neon, use the pooled URL for requests and the direct URL for maintenance. Keep queries in domain operations.

Workflow steps use the worker pool with the server's DATABASE_URL. Keep credentials out of serialized jobs.

Keep `local-identity.sql` aligned with the managed user columns needed for foreign keys and introspection and the local Better Auth credential and session tables. Keep the two local login addresses reserved for the original seed IDs. Run it only on the private local cluster. Never apply it to Neon or add it to the application migrations.
