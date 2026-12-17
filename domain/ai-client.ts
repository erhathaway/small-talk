// Main-agent turns and explicit refreshes share these reads. Only the
// persisted thread identifies whose records a workflow may open.
import { eq } from "drizzle-orm";
import type { Database } from "../db/connection";
import { aiConversations } from "../generated/schema";
import { clientContext } from "../types/client";
import { labDocumentSchema, type ReportedField } from "../types/lab-report";
import { getClient, resolveUser } from "./access";
import { clientReports } from "./reports";

export async function aiClientScope(db: Database, thread: string) {
  const [bound] = await db
    .select()
    .from(aiConversations)
    .where(eq(aiConversations.id, thread));
  if (!bound) throw new Error("Conversation unavailable");
  const user = await resolveUser(db, { id: bound.providerId });
  const client = user?.provider && (await getClient(db, user, bound.clientId));
  if (!client || !user) throw new Error("Client unavailable");
  return { client, reports: clientReports(db, user, client.id) };
}

export const aiReported = (field?: ReportedField) =>
  field?.status === "reported" ? field.value : undefined;

export async function aiClientRead(
  db: Database,
  thread: string,
  read: "overview" | "profile" | "context" | "notes" | "note" | "labs",
  selected?: string,
) {
  const { client, reports } = await aiClientScope(db, thread);
  const { notes, ...context } = clientContext.parse(client.context);
  const profile = {
    displayName: client.displayName,
    birthDate: context.birthDate,
    sex: context.sex,
  };
  const entries = notes?.trim() ? [{ id: "profile", content: notes }] : [];
  const retrievedAt = new Date().toISOString();
  if (read === "profile") return { retrievedAt, client: profile };
  if (read === "context") return { retrievedAt, context };
  if (read === "notes") return { retrievedAt, notes: entries };
  if (read === "note") return { retrievedAt, note: entries[0] ?? null };

  // Keep a pending replacement visible alongside the last readable version.
  const [versions, latest] = await Promise.all([
    reports.list(),
    reports.overview(),
  ]);
  const labs = Array.from(
    Map.groupBy(versions, (row) => row.documentId),
    ([documentId, rows]) => {
      const newest = rows[0];
      const ready = latest.find((run) => rows.some((row) => row.id === run.id));
      const document = ready && labDocumentSchema.parse(ready.result);
      return {
        documentId,
        filename: newest.name,
        uploadedAt: rows.at(-1)?.created,
        status: newest.status,
        duplicate: newest.duplicate,
        versions: rows.map((row) => ({
          extractionId: row.id,
          version: row.version,
          status: row.status,
        })),
        extractionId: ready?.id,
        reports:
          document?.reports.map((report) => ({
            reportId: report.id,
            laboratory: aiReported(report.laboratory),
            collections: report.collections.map((c) => ({
              id: c.id,
              date: c.collected.iso ?? aiReported(c.collected.original),
              panels: c.panels.map((p) => ({
                name: aiReported(p.name),
                observationCount: p.observations.length,
              })),
            })),
          })) ?? [],
      };
    },
  );
  if (read === "labs") return { retrievedAt, labs };
  return {
    retrievedAt,
    client: profile,
    context,
    notes: entries,
    labs,
    selectedExtractionId: versions.some((row) => row.id === selected)
      ? selected
      : undefined,
  };
}
