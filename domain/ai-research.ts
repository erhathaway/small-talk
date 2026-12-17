// Keep researcher inputs separate from the provider's transcript. A turn
// can reserve work and look up results only inside its own conversation.
import { and, eq, asc, inArray, isNull, or, sql, notExists } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { aiToolFailure } from "../types/ai-tools";
import type { Database } from "../db/connection";
import {
  clients,
  aiMessages as messages,
  aiResearchJobs as jobs,
  aiConversations as threads,
} from "../generated/schema";
import type { Identity } from "../types/auth";
import {
  aiFindings,
  aiResearchCard,
  type AiFindings,
} from "../types/ai-research";
import type { AiFailure } from "../types/ai-conversations";
import { aiPublicQuestion } from "./ai-public-question";
import { aiFailureMessage } from "./ai-failures";

// Keep the full attempt chain for recovery while presenting one current
// result per objective in cards, notices and the assistant's tool output.
function currentAttempt(db: Database) {
  const next = alias(jobs, "next_attempt");
  return notExists(
    db.select({ id: next.id }).from(next).where(eq(next.retryOf, jobs.id)),
  );
}

export async function aiRetryResearch(
  db: Database,
  thread: string,
  run: string,
  jobId: string,
) {
  return db.transaction(async (tx) => {
    // A completion turn can repeat only its own failed objectives. Copy
    // the original public input so the model cannot expand the request.
    const [job] = await tx
      .select()
      .from(jobs)
      .where(
        and(
          eq(jobs.id, jobId),
          eq(jobs.conversationId, thread),
          eq(jobs.replyRunId, run),
          eq(jobs.replyPending, true),
          eq(jobs.status, "failed"),
        ),
      )
      .for("update");
    if (!job || !aiToolFailure(job.failureCode, job.retryCount).retryable)
      return;
    const [prior] = await tx
      .select()
      .from(jobs)
      .where(eq(jobs.retryOf, job.id));
    if (prior) return prior;
    const [retry] = await tx
      .insert(jobs)
      .values({
        conversationId: thread,
        messageId: job.messageId,
        question: job.question,
        objectiveKey: job.objectiveKey,
        retryOf: job.id,
        retryCount: job.retryCount + 1,
      })
      .returning();
    return retry;
  });
}

export async function aiReserveResearch(
  db: Database,
  attempt: string,
  question: string,
) {
  return db.transaction(async (tx) => {
    const [reply] = await tx
      .select()
      .from(messages)
      .where(
        and(eq(messages.attemptId, attempt), eq(messages.status, "generating")),
      )
      .for("update");
    if (!reply) return;
    const conversationId = reply.conversationId;
    const [owner] = await tx
      .select({ displayName: clients.displayName, context: clients.context })
      .from(threads)
      .innerJoin(
        clients,
        and(
          eq(clients.id, threads.clientId),
          eq(clients.providerId, threads.providerId),
        ),
      )
      .where(eq(threads.id, conversationId));
    if (!owner || !aiPublicQuestion(question, owner)) return;
    const [anchor] = await tx
      .select({ id: messages.id })
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, conversationId),
          eq(messages.sequence, reply.sequence - 1),
          eq(messages.role, "user"),
        ),
      );
    if (!anchor) return;
    const objectiveKey = question.toLowerCase().replace(/\s+/g, " ");
    const existing = await tx
      .select()
      .from(jobs)
      .where(
        and(
          eq(jobs.conversationId, conversationId),
          eq(jobs.messageId, anchor.id),
          currentAttempt(db),
        ),
      );
    const prior = existing.find((row) => row.objectiveKey === objectiveKey);
    if (prior) return prior;
    // Two independent searches cover the parallel comparison demo and bound
    // accidental fan-out across repeat tool calls for the same question.
    if (existing.length >= 2) return;
    const [job] = await tx
      .insert(jobs)
      .values({ conversationId, messageId: anchor.id, question, objectiveKey })
      .returning();
    return job;
  });
}

export async function aiGetResearch(db: Database, attempt: string) {
  const rows = await db
    .select({
      id: jobs.id,
      question: jobs.question,
      status: jobs.status,
      findings: jobs.findings,
    })
    .from(jobs)
    .innerJoin(messages, eq(messages.conversationId, jobs.conversationId))
    .where(
      and(
        eq(messages.attemptId, attempt),
        eq(messages.status, "generating"),
        currentAttempt(db),
      ),
    )
    .orderBy(asc(jobs.createdAt));
  return rows.map((row) => ({
    ...row,
    findings: row.findings ? aiFindings.parse(row.findings) : null,
  }));
}

export async function aiClaimResearch(db: Database, id: string, runId: string) {
  const [job] = await db
    .update(jobs)
    .set({ runId, status: "running" })
    .where(
      and(
        eq(jobs.id, id),
        inArray(jobs.status, ["starting", "running"]),
        or(isNull(jobs.runId), eq(jobs.runId, runId)),
      ),
    )
    .returning({ question: jobs.question, retryCount: jobs.retryCount });
  return job;
}

export async function aiSaveResearch(
  db: Database,
  id: string,
  runId: string,
  result: AiFindings | AiFailure,
) {
  const owner = and(eq(jobs.id, id), eq(jobs.runId, runId));
  const outcome =
    typeof result === "string"
      ? { status: "failed", failureCode: result }
      : { status: "completed", findings: aiFindings.parse(result) };
  await db
    .update(jobs)
    .set({ ...outcome, completedAt: sql`now()` })
    .where(and(owner, eq(jobs.status, "running")));
  // A lost acknowledgment can arrive after a successful write. Always use
  // the committed outcome to decide whether to summarize or signal failure.
  const [saved] = await db.select().from(jobs).where(owner);
  return saved;
}

export async function aiSaveSummary(
  db: Database,
  id: string,
  runId: string,
  outcome: { summary: string } | { summaryFailure: AiFailure },
) {
  await db
    .update(jobs)
    .set(outcome)
    .where(
      and(
        eq(jobs.id, id),
        eq(jobs.runId, runId),
        eq(jobs.status, "completed"),
        isNull(jobs.summary),
        isNull(jobs.summaryFailure),
      ),
    );
}

export async function aiAcknowledgeResearch(
  db: Database,
  thread: string,
  id: string,
  status: "completed" | "failed",
) {
  await db
    .update(jobs)
    .set({ acknowledgedAt: sql`now()` })
    .where(
      and(
        eq(jobs.conversationId, thread),
        eq(jobs.id, id),
        eq(jobs.status, status),
        isNull(jobs.acknowledgedAt),
      ),
    );
}

export async function aiResearchCards(
  db: Database,
  user: Identity,
  client: string,
  thread: string,
) {
  if (!user.provider) throw new Error("Provider required");
  const rows = await db
    .select({ job: jobs })
    .from(jobs)
    .innerJoin(threads, eq(threads.id, jobs.conversationId))
    .where(
      and(
        eq(threads.providerId, user.id),
        eq(threads.clientId, client),
        eq(threads.id, thread),
        currentAttempt(db),
      ),
    )
    .orderBy(asc(jobs.createdAt));
  return rows.map(({ job }) => {
    const code = job.failureCode ?? job.summaryFailure;
    return aiResearchCard.parse({
      ...job,
      seen: !!job.seenAt,
      replyError: job.replyFailure
        ? aiFailureMessage(job.replyFailure, user.admin)
        : null,
      error: code ? aiFailureMessage(code, user.admin) : null,
    });
  });
}

export function aiResearchNotices(db: Database, user: Identity) {
  if (!user.provider) throw new Error("Provider required");
  const pending = sql<boolean>`((${jobs.replyPending} and ${jobs.replyRunId} is not null) or ${jobs.completedAt} is null or (${jobs.status}='completed' and ${jobs.summary} is null and ${jobs.summaryFailure} is null))`;
  return db
    .select({
      id: jobs.id,
      clientId: threads.clientId,
      conversationId: threads.id,
      status: jobs.status,
      pending,
      seen: sql<boolean>`${jobs.seenAt} is not null`,
    })
    .from(jobs)
    .innerJoin(threads, eq(threads.id, jobs.conversationId))
    .where(
      and(
        eq(threads.providerId, user.id),
        currentAttempt(db),
        or(isNull(jobs.seenAt), pending),
      ),
    )
    .orderBy(asc(jobs.createdAt));
}

export async function aiMarkSeen(db: Database, user: Identity, id: string) {
  if (!user.provider) throw new Error("Provider required");
  const owned = db
    .select({ id: threads.id })
    .from(threads)
    .where(eq(threads.providerId, user.id));
  await db
    .update(jobs)
    .set({ seenAt: sql`now()` })
    .where(
      and(
        eq(jobs.id, id),
        inArray(jobs.conversationId, owned),
        inArray(jobs.status, ["completed", "failed"]),
        isNull(jobs.seenAt),
      ),
    );
}

// Reconcile only jobs visible to this provider. A two-minute grace period
// leaves room for cold starts before treating a missing binding as failed.
// A late researcher cannot claim a terminal job or start a paid search.
export async function aiResearchRecovery(db: Database, user: Identity) {
  if (!user.provider) throw new Error("Provider required");
  const owned = db
    .select({ id: threads.id })
    .from(threads)
    .where(eq(threads.providerId, user.id));
  await db
    .update(jobs)
    .set({ status: "failed", failureCode: "workflow", completedAt: sql`now()` })
    .where(
      and(
        inArray(jobs.conversationId, owned),
        eq(jobs.status, "starting"),
        isNull(jobs.runId),
        sql`${jobs.createdAt}<now()-interval '2 minutes'`,
      ),
    );
  return db
    .select({
      id: jobs.id,
      conversationId: jobs.conversationId,
      runId: jobs.runId,
      status: jobs.status,
      acknowledged: jobs.acknowledgedAt,
      replyRunId: jobs.replyRunId,
      replyPending: jobs.replyPending,
    })
    .from(jobs)
    .where(
      and(
        inArray(jobs.conversationId, owned),
        or(
          eq(jobs.status, "running"),
          and(eq(jobs.replyPending, true), sql`${jobs.replyRunId} is not null`),
          and(
            eq(jobs.status, "completed"),
            isNull(jobs.summary),
            isNull(jobs.summaryFailure),
          ),
          and(
            isNull(jobs.acknowledgedAt),
            inArray(jobs.status, ["completed", "failed"]),
          ),
        ),
      ),
    );
}
