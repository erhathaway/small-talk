// One assistant can report progress on a question at a time. The final
// turn reads every sibling, including evidence already shared in chat.
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "../db/connection";
import {
  aiConversations as threads,
  aiMessages as messages,
  aiResearchJobs as jobs,
} from "../generated/schema";
import { aiMessage, type AiFailure } from "../types/ai-conversations";
import type { AiEvidence } from "../types/ai-labs";
import { aiHistory } from "./ai-conversations";
import { aiToolFailure } from "../types/ai-tools";
import { aiFindings } from "../types/ai-research";

export async function aiClaimResearchReply(
  db: Database,
  thread: string,
  jobId: string,
  run: string,
) {
  return db.transaction(async (tx) => {
    const [job] = await tx
      .select()
      .from(jobs)
      .where(and(eq(jobs.conversationId, thread), eq(jobs.id, jobId)));
    if (!job?.completedAt || !job.replyPending) return;
    const scope = eq(messages.conversationId, thread);
    const [question] = await tx
      .select()
      .from(messages)
      .where(
        and(scope, eq(messages.id, job.messageId), eq(messages.role, "user")),
      )
      .for("update");
    if (!question) return;
    // The original turn can still dispatch a second researcher.
    const [receipt] = await tx
      .select()
      .from(messages)
      .where(and(scope, eq(messages.sequence, question.sequence + 1)));
    if (receipt?.status === "generating") return "wait" as const;
    const group = await tx
      .select()
      .from(jobs)
      .where(
        and(eq(jobs.conversationId, thread), eq(jobs.messageId, question.id)),
      )
      .orderBy(asc(jobs.createdAt));
    if (!group.some((row) => row.id === jobId && row.replyPending)) return;
    if (
      group.some(
        (row) => row.replyPending && row.replyRunId && row.replyRunId !== run,
      )
    )
      return "wait" as const;

    // Coalesce simultaneous completions. A later event sees only the jobs
    // that arrived after this snapshot and can build on the earlier reply.
    const superseded = new Set(group.map((row) => row.retryOf));
    const current = group.filter((row) => !superseded.has(row.id));
    const ready = current.filter((row) => row.completedAt && row.replyPending);
    await tx
      .update(jobs)
      .set({ replyRunId: run })
      .where(
        inArray(
          jobs.id,
          ready.map((row) => row.id),
        ),
      );
    // Earlier turns can supply context for requests like “compare this
    // with the one you researched yesterday”. Keep it out of web queries.
    const history = await aiHistory(tx, receipt);
    return {
      question: aiMessage.parse(question).parts[0].text,
      selected: aiMessage.parse(question).parts[0].extractionId,
      conversation: history,
      final: current.every((row) => row.completedAt),
      results: current.map((row) => ({
        jobId: row.id,
        retries: row.retryCount,
        failure:
          row.status === "failed"
            ? aiToolFailure(row.failureCode, row.retryCount)
            : null,
        objective: row.question,
        status: row.status,
        newlyReturned: row.replyPending && !!row.completedAt,
        findings: row.findings ? aiFindings.parse(row.findings) : null,
      })),
    };
  });
}

export async function aiFinishResearchReply(
  db: Database,
  thread: string,
  run: string,
  outcome: { text: string; evidence?: AiEvidence } | { failure: AiFailure },
) {
  return db.transaction(async (tx) => {
    // Reserve the next sequence only after inference. A provider can keep
    // chatting while the assistant reads the results.
    const [owner] = await tx
      .select()
      .from(threads)
      .where(eq(threads.id, thread))
      .for("update");
    if (!owner) return;
    const [last] = await tx
      .select()
      .from(messages)
      .where(eq(messages.conversationId, thread))
      .orderBy(desc(messages.sequence))
      .limit(1);
    if (last.status === "generating") return "wait" as const;
    const saved = await tx
      .update(jobs)
      .set({
        replyPending: false,
        replyFailure: "failure" in outcome ? outcome.failure : null,
      })
      .where(
        and(
          eq(jobs.conversationId, thread),
          eq(jobs.replyRunId, run),
          eq(jobs.replyPending, true),
        ),
      )
      .returning({ messageId: jobs.messageId });
    if (!saved.length || !("text" in outcome) || !outcome.text) return;
    // If another result arrived during generation, let the next turn
    // synthesize it instead of publishing an obsolete “still waiting” note.
    const [newer] = await tx
      .select({ id: jobs.id })
      .from(jobs)
      .where(
        and(
          eq(jobs.conversationId, thread),
          eq(jobs.messageId, saved[0].messageId),
          eq(jobs.replyPending, true),
          sql`${jobs.completedAt} is not null`,
        ),
      )
      .limit(1);
    if (newer) return;
    await tx.insert(messages).values({
      conversationId: thread,
      sequence: last.sequence + 1,
      role: "assistant",
      status: "completed",
      attemptId: crypto.randomUUID(),
      runId: run,
      parts: [
        { type: "text", text: outcome.text },
        ...(outcome.evidence
          ? [{ type: "data-aiLabs", data: outcome.evidence }]
          : []),
      ],
    });
    await tx
      .update(threads)
      .set({ updatedAt: sql`now()` })
      .where(eq(threads.id, thread));
  });
}
