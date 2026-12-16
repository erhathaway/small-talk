/**
 * bun run db:remove-deleted-report-files --local (or --blob)
 *
 * Drain the queue left by deleted documents locally or via DATABASE_URL_UNPOOLED for Blob.
 * A Blob run also needs the private store token. Print only a count. This
 * never reads a report, calls a model or chooses a folder from user input.
 */
import { localUrl } from "../db/local";
import { connect } from "../db/connection";
import { cleanDeletedFiles } from "../domain/extraction-jobs";
import { removeReportFiles } from "../workflow/extract-lab-results-from-pdf/artifacts";

const mode = process.argv[2];
if (!["--local", "--blob"].includes(mode) || process.argv.length !== 3)
  throw new Error("Choose --local or --blob");
const local = mode === "--local";
if (!local && !process.env.BLOB_READ_WRITE_TOKEN)
  throw new Error("Missing private Blob credentials");
const db = connect(local ? localUrl : process.env.DATABASE_URL_UNPOOLED);
try {
  const count = await cleanDeletedFiles(db, local ? "local" : "blob", (id) =>
    removeReportFiles(id, local),
  );
  console.log("Cleared report folders", count);
} finally {
  await db.$client.end();
}
