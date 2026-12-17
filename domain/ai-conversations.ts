// A provider owns the thread through the client. Workers receive only a
// reservation ID and must claim it before reading history or writing a reply.
import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import type { Database } from "../db/connection";
import {
  aiConversations as threads,
  aiMessages as messages,
} from "../generated/schema";
import {
  aiMessage,
  type AiQuestion,
  type AiFailure,
  type AiRow,
  type AiThread,
} from "../types/ai-conversations";
import type { Identity } from "../types/auth";
import type { AiEvidence } from "../types/ai-labs";
import { aiResearchCards } from "./ai-research";
import { aiFailureMessage } from "./ai-failures";
import { getClient } from "./access";

export function aiConversations(
  db: Database,
  user: Identity,
  clientId: string,
) {
  if (!user.provider) throw new Error("Provider required");
  const owner = and(
    eq(threads.providerId, user.id),
    eq(threads.clientId, clientId),
  );
  const scope = (id: string) => and(owner, eq(threads.id, id));
  return {
    async create() {
      if (!(await getClient(db, user, clientId))) return;
      const [thread] = await db
        .insert(threads)
        .values({ providerId: user.id, clientId })
        .returning({ id: threads.id });
      return thread;
    },
    list() {
      return (
        db
          // Sequence one is the provider's opening question. Keep the index
          // compact even when the provider pastes a long note into chat.
          .select({
            id: threads.id,
            updatedAt: threads.updatedAt,
            title: sql<
              string | null
            >`left(${messages.parts} #>> '{0,text}', 160)`,
          })
          .from(threads)
          .leftJoin(
            messages,
            and(
              eq(messages.conversationId, threads.id),
              eq(messages.sequence, 1),
              eq(messages.role, "user"),
            ),
          )
          .where(owner)
          .orderBy(desc(threads.updatedAt))
      );
    },
    async load(id: string): Promise<AiThread | undefined> {
      // Read cards first so a finished update always includes its committed message.
      const research = await aiResearchCards(db, user, clientId, id);
      const rows = await db
        .select({ message: messages })
        .from(threads)
        .leftJoin(messages, eq(messages.conversationId, threads.id))
        .where(scope(id))
        .orderBy(asc(messages.sequence));
      if (!rows.length) return;
      const last = rows.at(-1)?.message;
      return {
        id,
        research,
        messages: rows.flatMap(({ message }) =>
          message?.status === "completed" ? [aiMessage.parse(message)] : [],
        ),
        active:
          last?.status === "generating"
            ? { runId: last.runId, replyId: last.id }
            : null,
        failures: rows.flatMap(({ message }, i) => {
          const question = rows[i - 1]?.message;
          if (message?.status !== "interrupted" || !question) return [];
          return [
            {
              questionId: question.id,
              message: aiFailureMessage(message.failureCode, user.admin),
            },
          ];
        }),
        retryOf: last?.status === "interrupted" ? last.attemptId : null,
      };
    },
    async reply(id: string, replyId: string) {
      const [row] = await db
        .select({ message: messages })
        .from(threads)
        .innerJoin(messages, eq(messages.conversationId, threads.id))
        .where(
          and(
            scope(id),
            eq(messages.id, replyId),
            eq(messages.role, "assistant"),
          ),
        );
      return row?.message;
    },
    reserve(id: string, question: AiQuestion) {
      return db.transaction(async (tx) => {
        // Serialize senders across tabs, but release the lock before contacting Workflow.
        const [thread] = await tx
          .select()
          .from(threads)
          .where(scope(id))
          .for("update");
        if (!thread) return;
        const byThread = eq(messages.conversationId, id);
        const [existing] = await tx
          .select()
          .from(messages)
          .where(and(byThread, eq(messages.id, question.messageId)));
        if (existing) {
          if (
            existing.role !== "user" ||
            aiMessage.parse(existing).parts[0]?.text !== question.text
          )
            return "conflict" as const;
          const [reply] = await tx
            .select()
            .from(messages)
            .where(and(byThread, eq(messages.sequence, existing.sequence + 1)));
          // An explicit retry replaces only the latest failed attempt. A
          // delayed double-click cannot start another paid generation.
          if (question.retryOf) {
            if (
              reply?.attemptId !== question.retryOf ||
              reply.status !== "interrupted"
            )
              return "conflict" as const;
            const [latest] = await tx
              .select({ id: messages.id })
              .from(messages)
              .where(byThread)
              .orderBy(desc(messages.sequence))
              .limit(1);
            if (latest.id !== reply.id) return "conflict" as const;
            const [retry] = await tx
              .update(messages)
              .set({
                status: "generating",
                attemptId: crypto.randomUUID(),
                runId: null,
                failureCode: null,
              })
              .where(
                and(
                  byThread,
                  eq(messages.id, reply.id),
                  eq(messages.attemptId, question.retryOf),
                ),
              )
              .returning();
            return retry;
          }
          return reply;
        }
        if (question.retryOf) return "conflict" as const;
        const [last] = await tx
          .select()
          .from(messages)
          .where(byThread)
          .orderBy(desc(messages.sequence))
          .limit(1);
        if (last?.status === "generating") return "busy" as const;
        const sequence = (last?.sequence ?? 0) + 1;
        const [, reply] = await tx
          .insert(messages)
          .values([
            {
              conversationId: id,
              id: question.messageId,
              sequence,
              role: "user",
              status: "completed",
              parts: [
                {
                  type: "text",
                  text: question.text,
                  extractionId: question.extractionId,
                },
              ],
            },
            {
              conversationId: id,
              sequence: sequence + 1,
              role: "assistant",
              status: "generating",
              attemptId: crypto.randomUUID(),
            },
          ])
          .returning();
        await tx
          .update(threads)
          .set({ updatedAt: sql`now()` })
          .where(scope(id));
        return reply;
      });
    },
  };
}

// The start hook serializes inbox owners. Ignore events for a different
// thread, a finished reply, or a child that has already claimed its run.
export async function aiPending(
  db: Database,
  id: string,
  owner: string,
  attempt: string,
) {
  const [pending] = await db
    .select({ id: messages.id })
    .from(messages)
    .where(
      and(
        eq(messages.conversationId, id),
        eq(messages.attemptId, attempt),
        eq(messages.status, "generating"),
        isNull(messages.runId),
      ),
    );
  if (!pending) return false;
  await db
    .update(threads)
    .set({ coordinatorRunId: owner })
    .where(
      and(
        eq(threads.id, id),
        sql`${threads.coordinatorRunId} is distinct from ${owner}`,
      ),
    );
  return true;
}

// Either side of the start boundary may arrive first. The second caller
// can reuse the binding only when both IDs agree.
export async function aiBind(db: Database, attempt: string, runId: string) {
  const [reply] = await db
    .update(messages)
    .set({ runId })
    .where(
      and(
        eq(messages.attemptId, attempt),
        eq(messages.status, "generating"),
        or(isNull(messages.runId), eq(messages.runId, runId)),
      ),
    )
    .returning();
  return reply;
}

export async function aiHistory(db: Pick<Database, "select">, reply: AiRow) {
  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, reply.conversationId))
    .orderBy(asc(messages.sequence));
  // Omit prior unanswered questions so a failed exchange cannot become
  // an instruction for a later turn.
  return rows
    .filter(
      (row, i) =>
        row.status === "completed" &&
        (row.role === "assistant" ||
          rows[i + 1]?.status === "completed" ||
          rows[i + 1]?.id === reply.id),
    )
    .map((row) => {
      const message = aiMessage.parse(row);
      // Previous citations locate the intended collection without feeding
      // old measurements back as facts. Fetch the original fields again.
      const refs = message.parts.flatMap((part) =>
        part.type === "data-aiLabs"
          ? part.data.readings.map(
              ({ extractionId, reportId, observationId }) => ({
                extractionId,
                reportId,
                observationId,
              }),
            )
          : [],
      );
      const first = message.parts[0];
      if (refs.length)
        first.text += "\nPrevious lab references: " + JSON.stringify(refs);
      message.parts.splice(1);
      return message;
    });
}

export async function aiFinish(
  db: Database,
  attempt: string,
  runId: string,
  text?: string,
  failureCode: AiFailure = "workflow",
  evidence?: AiEvidence,
) {
  return db.transaction(async (tx) => {
    const [reply] = await tx
      .update(messages)
      .set(
        text
          ? {
              status: "completed",
              parts: [
                { type: "text", text },
                ...(evidence ? [{ type: "data-aiLabs", data: evidence }] : []),
              ],
            }
          : { status: "interrupted", failureCode },
      )
      .where(
        and(
          eq(messages.attemptId, attempt),
          eq(messages.runId, runId),
          eq(messages.status, "generating"),
        ),
      )
      .returning();
    if (reply)
      await tx
        .update(threads)
        .set({ updatedAt: sql`now()` })
        .where(eq(threads.id, reply.conversationId));
    return Boolean(reply);
  });
}
