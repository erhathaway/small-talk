# Provider reports

## Run the provider workspace

1. Complete [database setup](03-authentication.md#database-setup). On an existing database, stop the dev server and run `bun run db:migrate` before opening the provider workspace.
2. For local testing set `DEV_AUTH_BYPASS=true`, `DEV_AUTH_ROLE=provider` and `AI_GATEWAY_API_KEY` in the root `.env.local`. Run `bun run dev` and open [Clients](http://localhost:5173/clients).
3. Choose **New client** or open an existing synthetic client. **Edit client** saves optional details, notes and additional text fields. Clear both entries to remove a custom field.
4. Choose **Upload PDF** and select a synthetic lab report up to 4 MB. Confirm that all reports belong to the selected client. The reviewed fixtures can contain unrelated sample cases. Never use real patient data.
5. **Upload and process** starts a paid [three-reader workflow](../pdf-extraction-workflow/01-design.md#5-workflow-sdk). Watch the selected version move through Prepare, Read, Check and Save. You can leave and return without starting another run. Open a version from **Lab history**, then select an underlined field for its PDF evidence. **PDF** opens the original file.
6. **Correct** records a replacement value in the original unit with a reason. Select the edited value to inspect prior changes. **Reprocess** pays for a new extraction of the same PDF. Earlier results and their corrections remain on the earlier versions.

## Live processing

The selected version subscribes to its [progress endpoint](../../app/src/routes/%28provider%29/clients/%5BclientId%5D/reports/%5Bversion%5D/stream/+server.ts). The server looks up the SDK run for the signed-in provider, client and version. It sends only the stage, page, page count and reader number. Each page gets three independent readings. A two-page PDF therefore has six readings. Pages can finish out of order, and a retry counts once. Some pages also need an image check. The animation indicates activity, with no estimated time or percentage.

Reopening the report replays the saved workflow events. A dropped connection resumes from the last received event. When the stream ends, the page loads the saved result or failure state. A 20-second refresh while any version in the current storage environment is processing covers other uploads and interrupted streams. If the SDK reports a cancelled or failed run before the worker records its outcome, the next page load marks that version failed and unlocks reprocessing. An unavailable SDK does not count as a failure. With reduced motion enabled, the stage labels and counts still update.

## Interrupted uploads

PostgreSQL reserves a version before the upload is written. If saving the original fails, the app removes that reservation. If the server stops unexpectedly, a version without an SDK run ID expires after five minutes on the next page load in the same storage environment. A missing original needs a fresh upload. If the file is present, use **Reprocess**.

Both the request and the first workflow step can record the execution ID. The first ID wins. Only that execution can complete or fail that version. The five-minute limit never applies to a bound workflow. Progress messages are optional. A missed update cannot cause a paid reading to repeat. A page check establishes that all three readings finished even if a reading event was lost.

## Ownership and storage

The short client and PDF identifiers distinguish duplicate labels. The provider session and the full client ID in the URL constrain [every report operation](../../domain/reports.ts). PostgreSQL also checks that the uploader manages that client. A duplicate is a separate upload with its own versions. Identical files assigned to another client never affect the duplicate label.

The original lives at `provider-reports/<document-id>/original.pdf`. Each version uses a separate extraction UUID under that folder. Development uses `outputs/` on this machine. Hosted runs require a private Vercel Blob store with `BLOB_READ_WRITE_TOKEN`. Use the matching storage environment to open the file or reprocess it. Only authorized page images, geometry and the original are available through the provider file endpoint. Admin fixture history is independent.

The [worker](../../domain/extraction-jobs.ts) saves the validated report tree in PostgreSQL. The browser receives a table projection, separate correction entries and citation locations. A failed version does not hide a previous success. No browser subscription is required for a run to finish.

## Removal

- **Remove** deletes one upload, including all of its reports, versions, sources and corrections. A separate duplicate stays in the history.
- **Edit client → Delete client** requires typing `DELETE`. This removes the profile, context and every upload belonging to that client.
- **Account → Manage account** requires a real sign-in, the current password and `DELETE`. Local sign-in shortcuts cannot delete an identity. See [account deletion](03-authentication.md#account-deletion).

Database triggers queue each removed folder by random ID and storage location. The app clears matching files after the database transaction succeeds. An upload created during account deletion can enter the queue after the request lists the affected uploads. Check the queue for outstanding removals even when the request succeeds. An active writer locks the parent during a write. Deletion waits for that write, and subsequent writes fail when the parent is gone. Calls already sent to the Gateway may still incur charges.

If storage is unavailable, the queue retains unfinished removals. Each subsequent deletion retries cleanup for that storage environment. A failure on another upload stays queued independently. If a deletion spans local and hosted storage, run cleanup in the other environment too. To drain the queue manually use `bun run db:remove-deleted-report-files --local` on the original development machine or `bun run db:remove-deleted-report-files --blob` with the matching private store token. Both commands require `DATABASE_URL_UNPOOLED`. Run cleanup after out-of-band identity deletion, including email-confirmed deletion. Use distinct databases for distinct local storage roots.

## Database checks

Set `REPORT_TEST_DATABASE_URL` to a disposable local PostgreSQL database and run `bun test domain/reports.test.ts`. The integration test applies the SQL to a temporary schema with a synthetic identity table and removes that schema afterward. It tests authorization, duplicate uploads, concurrent reprocessing, immutable corrections, account cascades, late writes and cleanup failures. It makes no Gateway calls.
