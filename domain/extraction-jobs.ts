/** A worker may complete hours after upload. Lock the parent while writing
 * private bytes so deletion either waits for that write or prevents it.
 * A removed parent can never be recreated by a replayed workflow step. */
import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "../db/connection";
import {
  labDocuments,
  labExtractions as runs,
  pendingFileDeletions,
} from "../generated/schema";
import { labDocumentSchema } from "../types/lab-report";
import type { PdfJob } from "../types/pdf-workflow";

export async function writeIfOwned(
  db: Database,
  id: string,
  write: () => Promise<void>,
) {
  return db.transaction(async (tx) => {
    const [doc] = await tx
      .select({ id: labDocuments.id })
      .from(labDocuments)
      .where(eq(labDocuments.id, id))
      .for("key share");
    if (!doc) return false;
    await write();
    return true;
  });
}

export async function finishExtraction(
  db: Database,
  job: PdfJob,
  executionId: string | null,
  result?: unknown,
  issues = false,
) {
  if (!job.extraction) return;
  // A rejected duplicate worker also runs the failure handler. It must
  // never mark the winning worker's version failed. A launch error from
  // the request (null) can only settle a reservation no worker has claimed.
  const { id, version } = job.extraction;
  const report = result ? labDocumentSchema.parse(result) : null;
  if (
    report &&
    (report.documentId !== job.documentId ||
      report.extractionVersion !== version ||
      report.sha256 !== job.sha256)
  )
    throw new Error("Wrong extraction version");
  await db
    .update(runs)
    .set({
      status: report ? (issues ? "ready_with_issues" : "ready") : "failed",
      result: report,
    })
    .where(
      and(
        eq(runs.id, id),
        eq(runs.documentId, job.documentId),
        eq(runs.version, version),
        executionId === null
          ? isNull(runs.executionId)
          : eq(runs.executionId, executionId),
        eq(runs.status, "processing"),
      ),
    );
}

export async function bindExecution(
  db: Database,
  id: string,
  executionId: string,
) {
  // The HTTP request and the worker can race to record the same run.
  // A retry may reuse that binding, but cannot steal another execution.
  const [bound] = await db
    .update(runs)
    .set({ executionId })
    .where(
      and(
        eq(runs.id, id),
        eq(runs.status, "processing"),
        isNull(runs.executionId),
      ),
    )
    .returning({ id: runs.id });
  if (bound) return true;
  const [existing] = await db
    .select({ id: runs.id })
    .from(runs)
    .where(
      and(
        eq(runs.id, id),
        eq(runs.status, "processing"),
        eq(runs.executionId, executionId),
      ),
    );
  return !!existing;
}

export async function cleanDeletedFiles(
  db: Database,
  storage: "local" | "blob",
  remove: (id: string) => Promise<void>,
  requested?: readonly string[],
) {
  // Only database-generated tombstones can select a storage prefix. Cleanup
  // is repeatable if storage succeeded but the acknowledgement was lost.
  const queue = await db
    .select()
    .from(pendingFileDeletions)
    .where(eq(pendingFileDeletions.storage, storage));
  // A prior deletion may still need retrying. Attempt all of them, but
  // only report failures for this request. The maintenance CLI owns all.
  const current = requested && new Set(requested);
  const failures: unknown[] = [];
  let cleared = 0;
  for (const { documentId } of queue) {
    try {
      await remove(documentId);
      await db
        .delete(pendingFileDeletions)
        .where(eq(pendingFileDeletions.documentId, documentId));
      cleared++;
    } catch (error) {
      // Leave this folder queued, then continue with the next one.
      if (!current || current.has(documentId)) failures.push(error);
    }
  }
  if (failures.length)
    throw new AggregateError(
      failures,
      "Some private report files remain queued for deletion",
    );
  return cleared;
}

// Read after the cascade commits. An upload that finished during account
// deletion is now in the queue even if the initial request never saw it.
export function queuedUploads(
  db: Pick<Database, "select">,
  scope: { providerId: string; clientId?: string },
) {
  return db
    .select({
      id: pendingFileDeletions.documentId,
      storage: pendingFileDeletions.storage,
    })
    .from(pendingFileDeletions)
    .where(
      and(
        eq(pendingFileDeletions.providerId, scope.providerId),
        scope.clientId
          ? eq(pendingFileDeletions.clientId, scope.clientId)
          : undefined,
      ),
    );
}
