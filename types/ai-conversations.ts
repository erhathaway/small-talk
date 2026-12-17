// The browser submits one question. The server reconstructs the rest of the
// conversation and only passes a reserved attempt ID through the inbox.
import { aiTextPart, aiEvidencePart } from "./ai-labs";
import { aiResearchCard } from "./ai-research";
import { z } from "zod";
import type { aiMessages } from "../generated/schema";

export const aiQuestion = z.strictObject({
  messageId: z.uuid(),
  retryOf: z.uuid().optional(),
  extractionId: z.uuid().optional(),
  text: z.string().trim().min(1),
});
export type AiQuestion = z.infer<typeof aiQuestion>;
export const aiEvent = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("user.message"),
    attemptId: z.uuid(),
  }),
  z.strictObject({
    type: z.enum(["research.completed", "research.failed"]),
    jobId: z.uuid(),
  }),
]);
export const aiMessage = z.object({
  id: z.uuid(),
  role: z.enum(["user", "assistant"]),
  parts: z.tuple([aiTextPart], aiEvidencePart),
});
export type AiMessage = z.infer<typeof aiMessage>;
export type AiRow = typeof aiMessages.$inferSelect;
export const aiThread = z.object({
  id: z.uuid(),
  messages: z.array(aiMessage),
  research: z.array(aiResearchCard),
  active: z
    .object({ runId: z.string().nullable(), replyId: z.uuid() })
    .nullable(),
  failures: z.array(z.object({ questionId: z.uuid(), message: z.string() })),
  retryOf: z.uuid().nullable(),
});
export type AiThread = z.infer<typeof aiThread>;

export const aiThreadId = z.object({ id: z.uuid() });
export const aiThreadList = z.array(
  aiThreadId.extend({ updatedAt: z.string(), title: z.string().nullable() }),
);
export type AiThreadList = z.infer<typeof aiThreadList>;

export const aiFailure = z.enum([
  "evidence",
  "quota",
  "rate_limit",
  "credentials",
  "model",
  "timeout",
  "unavailable",
  "truncated",
  "cancelled",
  "workflow",
  "unknown",
]);
export type AiFailure = z.infer<typeof aiFailure>;
