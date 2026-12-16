// Public research is anchored to a saved question. Workspace notices carry
// only routing and status. Findings are loaded inside the authorized chat.
import { z } from "zod";

// Allow a short public query, keeping the researcher input small even for a long thread.
export const aiObjective = z.strictObject({
  question: z.string().trim().min(1).max(500),
});
// Only generalized population details belong in a public objective.
export const aiResearchRequest = aiObjective.extend({
  context: z
    .strictObject({
      ageGroup: z.string().optional(),
      sex: z.string().optional(),
      genderIdentity: z.string().optional(),
      lifeStage: z.string().optional(),
      conditions: z.array(z.string()).optional(),
      medications: z.array(z.string()).optional(),
      dietaryPatterns: z.array(z.string()).optional(),
      biomarkerPatterns: z.array(z.string()).optional(),
    })
    .optional(),
});
export type AiResearchRequest = z.infer<typeof aiResearchRequest>;
export const aiFindings = z.object({
  text: z.string().trim().min(1),
  links: z
    .array(z.object({ url: z.httpUrl(), title: z.string().optional() }))
    .min(1),
});
export type AiFindings = z.infer<typeof aiFindings>;
export const aiResearchStatus = z.enum([
  "starting",
  "running",
  "completed",
  "failed",
]);
export const aiResearchCard = z.object({
  id: z.uuid(),
  messageId: z.uuid(),
  retryCount: z.int().nonnegative(),
  question: z.string(),
  status: aiResearchStatus,
  findings: aiFindings.nullable(),
  summary: z.string().nullable(),
  replyPending: z.boolean(),
  replyError: z.string().nullable(),
  error: z.string().nullable(),
  seen: z.boolean(),
});
export type AiResearchCard = z.infer<typeof aiResearchCard>;
export const aiNotices = z.array(
  z.object({
    id: z.uuid(),
    clientId: z.uuid(),
    conversationId: z.uuid(),
    status: aiResearchStatus,
    seen: z.boolean(),
    pending: z.boolean(),
  }),
);
export type AiNotices = z.infer<typeof aiNotices>;
