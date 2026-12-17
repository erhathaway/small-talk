// Wait between questions without keeping an HTTP connection or model active.
import { getWorkflowMetadata } from "workflow";
import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { aiInbox, aiToken } from "./inbox";
import { aiAgentTurnWorkflow } from "../ai-agent-turn/workflow";
import { workerDatabase } from "../../db/connection";
import { aiAcknowledgeResearch } from "../../domain/ai-research";
import { aiPending, aiBind } from "../../domain/ai-conversations";

async function pending(id: string, owner: string, attempt: string) {
  "use step";
  return aiPending(workerDatabase(), id, owner, attempt);
}
async function bind(attempt: string, runId: string) {
  "use step";
  await aiBind(workerDatabase(), attempt, runId);
}

async function acknowledge(
  thread: string,
  id: string,
  status: "completed" | "failed",
) {
  "use step";
  await aiAcknowledgeResearch(workerDatabase(), thread, id, status);
}

export async function aiConversationWorkflow(id: string) {
  "use workflow";
  const owner = getWorkflowMetadata().workflowRunId;
  const inbox = aiInbox.create({ token: aiToken(id) });
  for await (const event of inbox) {
    if (event.type !== "user.message") {
      // Keep admitting provider messages while the assistant reviews evidence.
      try {
        await start(aiAgentTurnWorkflow, [{ thread: id, job: event.jobId }], {
          hook: { token: `ai-research-reply:${event.jobId}` },
        });
      } catch (error) {
        if (!HookConflictError.is(error)) throw error;
      }
      await acknowledge(
        id,
        event.jobId,
        event.type === "research.completed" ? "completed" : "failed",
      );
      continue;
    }
    const { attemptId } = event;
    if (!(await pending(id, owner, attemptId))) continue;
    // Wait only for admission. Each child has its own resumable stream.
    let runId: string;
    try {
      const child = await start(aiAgentTurnWorkflow, [attemptId], {
        hook: { token: `ai-turn:${attemptId}` },
      });
      runId = child.runId;
    } catch (error) {
      if (!HookConflictError.is(error) || !error.conflictingRunId) throw error;
      runId = error.conflictingRunId;
    }
    await bind(attemptId, runId);
  }
}
