/**
 * The upload is the unit of deletion. Each extraction is an independent
 * reading of that upload. Authorization always includes the current client,
 * even when the same provider owns both clients in a pair of open tabs.
 */
import { and, eq, desc, sql, isNull, isNotNull, inArray } from "drizzle-orm";
import type { Database } from "../db/connection";
import {
  clients,
  labDocuments as docs,
  labExtractions as runs,
  resultCorrections as edits,
} from "../generated/schema";
import type { Identity } from "../types/auth";
import {
  newDocument,
  correction,
  type Correction,
  type NewDocument,
} from "../types/client";
import { labDocumentSchema } from "../types/lab-report";

export function clientReports(db: Database, user: Identity, clientId: string) {
  if (!user.provider) throw new Error("Provider required");
  const scope = and(eq(docs.clientId, clientId), eq(docs.uploadedBy, user.id));
  return {
    async upload(input: NewDocument) {
      const file = newDocument.parse(input);
      return db.transaction(async (tx) => {
        const [client] = await tx
          .select({ id: clients.id })
          .from(clients)
          .where(and(eq(clients.id, clientId), eq(clients.providerId, user.id)))
          .for("update");
        if (!client) return;
        const [duplicate] = await tx
          .select({ id: docs.id })
          .from(docs)
          .where(and(scope, eq(docs.sha256, file.sha256)))
          .limit(1);
        const [document] = await tx
          .insert(docs)
          .values({ ...file, clientId, uploadedBy: user.id })
          .returning();
        const [run] = await tx
          .insert(runs)
          .values({ documentId: document.id, version: 1 })
          .returning();
        return { document, run, duplicate: !!duplicate };
      });
    },
    async reprocess(documentId: string) {
      return db.transaction(async (tx) => {
        // Serialize simultaneous requests so two tabs cannot allocate version 2.
        const [document] = await tx
          .select()
          .from(docs)
          .where(and(scope, eq(docs.id, documentId)))
          .for("update");
        if (!document) return;
        const [last] = await tx
          .select({ version: runs.version, status: runs.status })
          .from(runs)
          .where(eq(runs.documentId, documentId))
          .orderBy(desc(runs.version))
          .limit(1);
        if (last?.status === "processing") return;
        const [run] = await tx
          .insert(runs)
          .values({ documentId, version: (last?.version ?? 0) + 1 })
          .returning();
        return { document, run };
      });
    },
    list() {
      return db
        .select({
          id: runs.id,
          documentId: docs.id,
          storage: docs.storage,
          name: docs.filename,
          version: runs.version,
          status: runs.status,
          executionId: runs.executionId,
          created: runs.createdAt,
          // Rank uploads, not extraction attempts. All versions of the
          // oldest remaining copy share first place, even after a deletion.
          duplicate: sql<boolean>`dense_rank() over (
            partition by ${docs.sha256}
            order by ${docs.createdAt}, ${docs.id}
          ) > 1`,
        })
        .from(docs)
        .innerJoin(runs, eq(runs.documentId, docs.id))
        .where(scope)
        .orderBy(desc(runs.createdAt), desc(runs.version));
    },
    // A server can stop between reserving a version and starting its run.
    // Five minutes is a grace period for the upload to finish, never a
    // deadline for model work. Once either caller binds a run it is exempt.
    async expireUnstarted(storage: "local" | "blob") {
      await db
        .update(runs)
        .set({ status: "failed" })
        .from(docs)
        .where(
          and(
            scope,
            eq(docs.storage, storage),
            eq(runs.documentId, docs.id),
            eq(runs.status, "processing"),
            isNull(runs.executionId),
            sql`${runs.createdAt} < now() - interval '5 minutes'`,
          ),
        );
    },
    // Cancellation can stop the SDK before the worker handles its own
    // failure. A late status check must never overwrite a saved result.
    async markInterrupted(id: string, executionId: string) {
      const [updated] = await db
        .update(runs)
        .set({ status: "failed" })
        .from(docs)
        .where(
          and(
            scope,
            eq(runs.documentId, docs.id),
            eq(runs.id, id),
            eq(runs.executionId, executionId),
            eq(runs.status, "processing"),
          ),
        )
        .returning({ id: runs.id });
      return !!updated;
    },
    // An upload contributes its newest completed reading. Ignore pending
    // and failed attempts before choosing a version, so a reread never
    // makes the last usable results disappear. Separate uploads stay separate.
    async overview() {
      const latest = await db
        .selectDistinctOn([docs.id], {
          id: runs.id,
          result: runs.result,
          status: runs.status,
        })
        .from(docs)
        .innerJoin(runs, eq(runs.documentId, docs.id))
        .where(and(scope, isNotNull(runs.result)))
        .orderBy(docs.id, desc(runs.version));
      if (!latest.length) return [];

      // An observation ID is unique only within a version. Read the most
      // recent correction for each pair without fetching every edit reason.
      const changes = await db
        .selectDistinctOn([edits.extractionId, edits.observationId], {
          version: edits.extractionId,
          observation: edits.observationId,
          value: edits.value,
        })
        .from(edits)
        .where(
          inArray(
            edits.extractionId,
            latest.map((row) => row.id),
          ),
        )
        .orderBy(
          edits.extractionId,
          edits.observationId,
          desc(edits.createdAt),
        );
      return latest.map((row) => ({
        ...row,
        corrections: new Map(
          changes
            .filter((c) => c.version === row.id)
            .map((c) => [c.observation, c.value]),
        ),
      }));
    },
    async find(id: string) {
      const [row] = await db
        .select({
          id: runs.id,
          documentId: docs.id,
          storage: docs.storage,
          version: runs.version,
          status: runs.status,
          executionId: runs.executionId,
          result: runs.result,
        })
        .from(docs)
        .innerJoin(runs, eq(runs.documentId, docs.id))
        .where(and(scope, eq(runs.id, id)));
      return row;
    },
    history(id: string) {
      return db
        .select({
          id: edits.id,
          observationId: edits.observationId,
          value: edits.value,
          reason: edits.reason,
          created: edits.createdAt,
        })
        .from(docs)
        .innerJoin(runs, eq(runs.documentId, docs.id))
        .innerJoin(edits, eq(edits.extractionId, runs.id))
        .where(and(scope, eq(runs.id, id)))
        .orderBy(desc(edits.createdAt));
    },
    async correct(input: Correction) {
      const change = correction.parse(input);
      return db.transaction(async (tx) => {
        const [row] = await tx
          .select({ result: runs.result })
          .from(docs)
          .innerJoin(runs, eq(runs.documentId, docs.id))
          .where(and(scope, eq(runs.id, change.extractionId)))
          .for("share");
        if (!row?.result) return;
        // The observation lives inside this version's JSON, so a foreign
        // key alone cannot prove the edited row belongs to this report.
        const result = labDocumentSchema.parse(row.result);
        if (
          !result.reports.some((r) =>
            r.collections.some((c) =>
              c.panels.some((p) =>
                p.observations.some((o) => o.id === change.observationId),
              ),
            ),
          )
        )
          return;
        const [entry] = await tx
          .insert(edits)
          .values({ ...change, correctedBy: user.id })
          .returning({ id: edits.id });
        return entry;
      });
    },
    async remove(documentId: string) {
      const [row] = await db
        .delete(docs)
        .where(and(scope, eq(docs.id, documentId)))
        .returning({ id: docs.id, storage: docs.storage });
      return row;
    },
  };
}
