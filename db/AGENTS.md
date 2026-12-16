# Database connections

Keep the Postgres pool and transaction infrastructure here. Use the pooled URL for requests and the direct URL for migration and introspection commands. Keep queries in domain operations.

Workflow steps use the worker pool with the server's pooled DATABASE_URL. Keep credentials out of serialized jobs.
