# Domain operations

Accept a server-resolved identity. Check privileges and constrain client queries by provider ID. Match each approval to a directory email and ID. Accept signed Neon events or local Better Auth registration results for provider access. Match direct creation callbacks to the pending request ID and email without opening public registration. Require the direct creation result or explicit ownership confirmation for admin grants. Keep acceptance and profile creation in one transaction. Check for a credential login before manual recovery. Allow one admin-initiated directory deletion or demotion at a time before locking the acting grant. Hold the grant through directory commands. Derive affected uploads from the queue after cascading deletes. Bind approvals to a request ID, consume grants once and pass the acting admin ID to audit triggers inside the transaction. Preserve the last administrator across role changes and account deletion.

- Use `clientReports` for provider reads and writes. Scope even a known extraction UUID by provider and client. Only the first SDK execution bound to a version may complete or fail it. Reprocessing locks the parent document to allocate a new version. Mark an upload as a duplicate only while an older matching PDF exists for the same client.
- Keep reports as validated immutable trees. Corrections append to an observation within one version. Never overwrite original readings or apply an old correction to a new version.
- Lock the owning document while writing private upload files. Only the database deletion queue can select folders for cleanup.

Check `protected_accounts` by provider ID before self-service and administrative deletion. Keep deletion protection independent of role changes and email addresses.
