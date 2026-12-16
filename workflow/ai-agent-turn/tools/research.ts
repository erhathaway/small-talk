// Both initial dispatch and retries start a reserved job. Only the server
// chooses the thread, original public objective and remaining retry budget.
import { tool } from "ai";
import { z } from "zod";
import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { workerDatabase } from "../../../db/connection";
import {
  aiReserveResearch,
  aiRetryResearch,
  aiGetResearch,
  aiClaimResearch,
} from "../../../domain/ai-research";
import {
  aiResearchRequest,
  aiObjective,
  type AiResearchRequest,
} from "../../../types/ai-research";
import { aiRetryRequest } from "../../../types/ai-tools";
import { aiResearchWorkflow } from "../../ai-research-question/workflow";
import { aiRepeatableTool } from "./execution";

async function reserve(
  request:
    | { attempt: string; question: string }
    | { thread: string; run: string; jobId: string },
) {
  "use step";
  const db = workerDatabase();
  const job =
    "attempt" in request
      ? await aiReserveResearch(db, request.attempt, request.question)
      : await aiRetryResearch(db, request.thread, request.run, request.jobId);
  if (job) return { id: job.id, status: job.status, retries: job.retryCount };
}
async function bind(id: string, runId: string) {
  "use step";
  await aiClaimResearch(workerDatabase(), id, runId);
}
async function read(attempt: string) {
  "use step";
  return aiGetResearch(workerDatabase(), attempt);
}

async function launch(job: Awaited<ReturnType<typeof reserve>>) {
  if (!job) return { status: "unavailable", retryable: false };
  if (job.status !== "starting") return job;
  let runId: string;
  try {
    const run = await start(aiResearchWorkflow, [job.id], {
      hook: { token: `ai-research:${job.id}` },
    });
    runId = run.runId;
  } catch (error) {
    if (!HookConflictError.is(error) || !error.conflictingRunId) throw error;
    runId = error.conflictingRunId;
  }
  await bind(job.id, runId);
  return { ...job, status: "dispatched" };
}

export function aiResearchTools(attempt: string) {
  return {
    aiDispatchResearch: tool({
      description:
        "Start one independent web search only when explicitly asked. Write a general public question. Include only necessary broad population details in optional context. Never send identifiers, client details, personal information or report values.",
      inputSchema: aiResearchRequest,
      execute: aiRepeatableTool(
        async ({ question, context }: AiResearchRequest) => {
          const details = Object.entries(context ?? {})
            .filter(([, v]) => v?.length)
            .map(
              ([key, value]) =>
                key + " " + (Array.isArray(value) ? value.join(", ") : value),
            );
          const objective = aiObjective.safeParse({
            question: [question, ...details].join("\n"),
          });
          if (!objective.success)
            return { status: "unavailable", retryable: false };
          return launch(
            await reserve({ attempt, question: objective.data.question }),
          );
        },
      ),
    }),
    aiGetResearch: tool({
      description:
        "Read statuses and sourced findings for earlier investigations in this conversation. Use for follow-ups instead of repeating a search.",
      inputSchema: z.strictObject({}),
      execute: aiRepeatableTool(async (_input: Record<string, never>) =>
        read(attempt),
      ),
    }),
  };
}

export function aiRetryTools(thread: string, run: string) {
  return {
    aiRetryTool: tool({
      description:
        "Rerun one newly failed, retryable background objective with the same input if another attempt is likely to help. Returns a receipt, never the final result.",
      inputSchema: aiRetryRequest,
      execute: aiRepeatableTool(
        async ({ jobId }: z.infer<typeof aiRetryRequest>) =>
          launch(await reserve({ thread, run, jobId })),
      ),
    }),
  };
}
