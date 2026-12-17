# Initial limitations

These constraints apply to the internal demo. See the [domain model](02-domain-model.md) for the design and [open questions](05-open-questions.md) for decisions still pending.

## Major limitation — unassigned pages can leave reports incomplete

**A provider can see an incomplete report even when extraction finds every result.** If a page lacks enough evidence to identify its specimen, its results stay outside the structured report and cannot support chat answers about that report. Providers can inspect the original PDF. Only admins can review the unassigned results.

In the [Labcorp sample with an unassigned appendix](pdf-extraction-workflow/03-limitations.md#unassigned-pages), two printed results remain outside the report.

## Internal demo only

The MVP is for internal showcases with synthetic data. It is not intended for real users or patient records. HIPAA compliance work and production privacy controls are deferred.

Vercel deploys the app and workflows together. Hosted migrations are manual. A successful build alone cannot verify the database schema. See [migration checks and release ordering](sveltekit/07-deployment.md#required-pr-migration-check).

The MVP omits Neon branch management, a broader CI/CD pipeline, automated smoke tests, evaluation suites, dedicated error monitoring, and model evaluation or usage tracking. Functional nutrition knowledge sources remain undecided.

**The report integration test can change database functions outside its temporary schema.** Use only a disposable local database. See [database test isolation](sveltekit/04-limitations.md#database-test-isolation) before setting `REPORT_TEST_DATABASE_URL`.

## AI chat

See [AI chat limitations](ai/03-limitations.md) for conversation memory, coordinator recovery, streaming, research delivery and client scope.

## Provider access

- **Email and password only.** Admin approval is required. The demo omits email verification, password reset emails, and MFA. See [SvelteKit limitations](sveltekit/04-limitations.md) for registration risks and local testing constraints.
- **Account setup can stall or use a replacement invitation.** See [account management limitations](sveltekit/04-limitations.md#account-management) for email changes, overlapping requests and interrupted setup.
- **One provider per client.** A provider can manage many clients. Two providers cannot share a client record or jointly manage its reports.
- **No practices or organizations.** There are no shared practice workspaces, organization memberships, or practice-wide permissions.
- **Provider-only workspace.** Clients cannot sign in to review results or chat. A white-label client portal is a future option.

## Extraction review

Only admins can inspect extractions, model disagreements, and potential issues in `/admin`. Providers without admin access cannot review the extraction issue queue. They can see when a field is uncertain, inspect the original PDF, correct a result, or request reprocessing.

## Duplicate uploads

Duplicate detection is advisory. The provider sees a notice when the same file has already been uploaded for this client. Both uploads remain available. The system does not block, merge, delete, or skip either upload. Repeated observations may appear in the client’s history.

## Auditing and deletion

PostgreSQL triggers record application writes, with an exception for `protected_accounts`. The table shows who is protected from deletion today. It preserves no history of who enabled, changed or removed protection. Reads, PDF downloads and external service activity also fall outside the audit trail. Audit and correction history disappear with their owning records during cascading deletion.

Original PDFs have no automatic expiration or formal retention policy. They remain until explicitly deleted or their owner is deleted. Database cascades cannot remove private Blob files. The application must delete those files separately. Backup and external service retention remain unresolved.

**Self-service deletion can succeed even when the page reports an error.** If Neon deletes the identity but its response is lost, the app can skip local sign-out and immediate file cleanup. An admin should check whether the identity still exists before advising a retry. Private files remain queued until [cleanup runs](sveltekit/06-provider-reports.md#removal).
