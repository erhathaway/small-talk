# Provider reports

## Run the provider workspace

1. Complete [database setup](03-authentication.md#database-setup). On an existing checkout, run `bun run db:setup` before opening the provider workspace.
2. For live extraction and chat set `AI_GATEWAY_API_KEY` in the root `.env.local`. Run `bun run dev` and open [Clients](http://localhost:5173/clients) as the default admin.
3. Choose **New client** or open an existing synthetic client. **Edit client** saves optional details, notes and additional text fields. Clear both entries to remove a custom field.
4. Use **Choose a PDF** for the first upload or **Upload PDF** above existing reports. Choose **Upload PDF** to select or drop one synthetic PDF up to 4 MB, or **Labcorp sample** to pick a reviewed report by name and test number. Confirm the client before submitting. Use a synthetic test client for fixtures, which can contain unrelated sample cases. Never use real patient data.
5. **Upload and process** starts a paid [three-reader workflow](../pdf-extraction-workflow/01-design.md#5-workflow-sdk). Watch the selected version move through Prepare, Read, Check and Save. You can leave and return without starting another run. Open a version from **Lab history → Reports**, then select an underlined field for its PDF evidence. **PDF** opens the original file.
6. **Correct** records a replacement value in the original unit with a reason. Select the edited value to inspect prior changes. **Reprocess** pays for a new extraction of the same PDF. Earlier results and their corrections remain on the earlier versions.

The Clients list shows saved AI conversations and unique extracted PDFs per client. Identical file contents count once across uploads and versions. A PDF counts as soon as any version has a result, including a result with issues.

## Client chat

Choose **Ask Small Talk** on any client tab to open the floating chat. Minimize it or press Escape to keep reading while a reply arrives. Each conversation keeps its own draft while you stay in the client workspace.

**AI Chat History** lists the opening question and last activity time for each conversation, most recent first. Select a row to reopen that thread in the floating panel. Research notifications open the same panel on the originating conversation.

Choose a suggestion to fill the composer. Press Enter to send or Shift+Enter for a line break. The first send creates a conversation. Choose **New chat** for an independent conversation or use the conversation menu to reopen a saved one.

Each reply uses GPT-6.3 Astra through AI Gateway and incurs model charges. Each main turn loads the authorized client’s profile, custom fields, provider note and inventory of uploaded labs. It can refresh these records and retrieve this thread’s research. The selected version gives “this report” a starting point. Ask for a named report or collection date if an upload contains several reports. Leaving the client workspace detaches the reader while the reply finishes on the server.

**Recovery.** Select the conversation in **AI Chat History** to resume a running reply. An interrupted question keeps its error beside it. **Retry reply** starts a fresh paid attempt for the latest failed exchange without duplicating the question. Admins see categorized diagnostics such as a Gateway budget limit, authentication failure or unavailable model. Other providers see a general error. Never paste a key into a message.

**Reported results.** Ask for a specific observation or a comparison across collection dates. Select an underlined value, unit, date, flag or interval in the answer to open the original extraction’s PDF evidence. The assistant can inspect a page image or a smaller region when a reading is disputed. Make corrections in Lab history. Calculations use the original reported series, with provider corrections shown separately. See the [client tools and comparison rules](../ai/06-step-3-plan.md).

**Web research.** Use public topics and synthetic data only. Ask for one or two independent web searches. Each researcher uses Astra and native web search through AI Gateway. The assistant summarizes each successful search in a separate call. Searches and summaries incur additional charges. Open **Findings and sources** to inspect the research and follow its links. The main assistant can post interim findings, retry a recoverable failure up to three times and synthesize completed results in chat. Public researchers receive a generalized objective. Keep identifying details and individual measurements out of research requests.

An investigation can finish while another question streams or after you leave. A workspace notice links back to its originating thread. Opening the destination marks the outcome seen. Findings stay with that client and conversation.

## Client navigation

In **Overview** and **Lab history**, an amber pill marks the specific biomarker, result, unit, reference range, flag or collection date that needs checking against the PDF. The pill distinguishes unverified, unreadable, ambiguous and unextracted fields. A blank on the original report does not trigger a pill. The notice names affected fields and links page-specific concerns to the original PDF when available. For example, an unmatched comment on page 2 triggers a page link without marking a verified result on that page. Select an amber pill to inspect any saved candidate readings. Expand **Show unverified comment** to compare a possible transcription with its PDF page. These previews never supply values for range comparisons or verified citations. Open **More to review** to see additional concerns. If the review file is unavailable, the saved results and field pills remain visible.

**Overview** shows one card per reading from the latest completed version of each uploaded PDF. Reprocessing leaves the previous results visible until the replacement succeeds. Select a filename to open that version in Lab history or a page number to see the PDF evidence. **Lab flags** filters by flags printed in the report. Range comparisons and provider corrections are separate from those flags.

**Lab history** opens first. **Client details** shows the saved profile, notes and additional fields. The tabs keep the selected report version in the URL. Use **Edit client** from any tab. Saving returns to the same tab and version if the report still exists.

## Sample uploads

The [shared sample loader](../../app/src/lib/server/labcorp-samples.ts) embeds the reviewed PDFs in the server build for local development and Vercel. The browser sends a six-digit test number. The server looks up its filename in the [manifest](../../fixtures/labcorp/samples.ts), checks the SHA-256 checksum and saves the original bytes as a new private client upload. Choosing a sample does not start a run until submission. The workflow extracts fresh results and applies the same duplicate notices, versioning and source links as a manual upload.

Follow the [fixture instructions](../../README.md#managing-labcorp-fixtures) to add reports. Commit the reviewed PDF and manifest entry together and redeploy. No startup download or public static copy is needed. Deleting the upload removes its private copy and versions. The bundled sample remains available.

## Live processing

The selected version subscribes to its [progress endpoint](../../app/src/routes/%28provider%29/clients/%5BclientId%5D/reports/%5Bversion%5D/stream/+server.ts). The server looks up the SDK run for the signed-in provider, client and version. It sends only the stage, page, page count and reader number. Each page gets three independent readings. A two-page PDF therefore has six readings. Pages can finish out of order, and a retry counts once. Some pages also need an image check. The animation indicates activity, with no estimated time or percentage.

Reopening the report replays the saved workflow events. A dropped connection resumes from the last received event. When the stream ends, the page loads the saved result or failure state. A 20-second refresh while any version in the current storage environment is processing covers other uploads and interrupted streams. If the SDK reports a cancelled or failed run before the worker records its outcome, the next page load marks that version failed and unlocks reprocessing. An unavailable SDK does not count as a failure. With reduced motion enabled, the stage labels and counts still update.

## Interrupted uploads

PostgreSQL reserves a version before the upload is written. If saving the original fails, the app removes that reservation. If the server stops unexpectedly, a version without an SDK run ID expires after five minutes on the next page load in the same storage environment. A missing original needs a fresh upload. If the file is present, use **Reprocess**.

Both the request and the first workflow step can record the execution ID. The first ID wins. Only that execution can complete or fail that version. The five-minute limit never applies to a bound workflow. Progress messages are optional. A missed update cannot cause a paid reading to repeat. A page check establishes that all three readings finished even if a reading event was lost.

## Ownership and storage

The short client and PDF identifiers distinguish duplicate labels. The provider session and the full client ID in the URL constrain [every report operation](../../domain/reports.ts). PostgreSQL also checks that the uploader manages that client. The **Duplicate PDF** pill marks each version of an upload when an older byte-for-byte match still exists for this client. Removing the oldest copy clears the pill on the next oldest. The **Reprocessed** pill marks v2 and later versions of the same upload. Both pills appear when a duplicate upload is reprocessed. Identical files assigned to another client never affect the duplicate label.

The original lives at `provider-reports/<document-id>/original.pdf`. Each version uses a separate extraction UUID under that folder. Development uses `outputs/` on this machine. Hosted runs require a private Vercel Blob store with `BLOB_READ_WRITE_TOKEN`. Use the matching storage environment to open the file or reprocess it. Only authorized page images, geometry and the original are available through the provider file endpoint. Admin fixture history is independent.

The [worker](../../domain/extraction-jobs.ts) saves the validated report tree in PostgreSQL. The browser receives a table projection, separate correction entries and citation locations. A failed version does not hide a previous success. No browser subscription is required for a run to finish.

## Removal

- **Remove** deletes one upload, including all of its reports, versions, sources and corrections. A separate duplicate stays in the history.
- **Edit client → Delete client** requires typing `DELETE`. This removes the profile, context and every upload belonging to that client.
- **Account → Manage account** requires a real sign-in, the current password and `DELETE`. Local sign-in shortcuts cannot delete an identity. See [account deletion](03-authentication.md#account-deletion).

Database triggers queue each removed folder by random ID and storage location. The app clears matching files after the database transaction succeeds. For account and client deletions the trigger keeps the provider and client IDs until cleanup succeeds. Reading these entries after the cascade includes uploads that finished while deletion was running. Failed removals stay queued for retry. An active writer locks the parent during a write. Deletion waits for that write, and subsequent writes fail when the parent is gone. Calls already sent to the Gateway may still incur charges.

If storage is unavailable, the queue retains unfinished removals. Each subsequent deletion retries cleanup for that storage environment. A failure on another upload stays queued independently. If a deletion spans local and hosted storage, run cleanup in the other environment too. To drain the queue manually use `bun run db:remove-deleted-report-files --local` on the original development machine or `bun run db:remove-deleted-report-files --blob` with the matching private store token. Only Blob cleanup uses `DATABASE_URL_UNPOOLED`. Local cleanup uses the checkout database. Run cleanup after out-of-band identity deletion, including email-confirmed deletion. Use distinct databases for distinct local storage roots.

## Database checks

> Read [database test isolation](04-limitations.md#database-test-isolation) first. The test requires a disposable local database with the application migrations already applied. It can alter functions in `public` outside the temporary schema.

In a **disposable clone** with no data to keep, run these commands from its root to include all database integration tests. The variable applies only to this test run. Keep it out of your regular checkout and `.env.local`.

```sh
bun install
bun run db:setup
REPORT_TEST_DATABASE_URL=$(bun -e 'import {localUrl} from "./db/local"; console.log(localUrl)') bun test
bun run db:stop
```

To run only the report tests, append `domain/reports.test.ts` to the `bun test` command above. The report integration test applies the SQL to a temporary schema with a synthetic identity table and removes that schema afterward. It tests authorization, duplicate uploads, concurrent reprocessing, immutable corrections, account cascades, late writes and cleanup failures. It makes no Gateway calls.
