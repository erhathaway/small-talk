// The child owns the reply until it commits, even if the reader leaves.
import { getWorkflowMetadata, getWritable } from "workflow";
import type { ModelCallStreamPart } from "@ai-sdk/workflow";
import { convertToModelMessages } from "ai";
import { aiClassifyFailure } from "../ai-shared/failure";
import type { AiFailure } from "../../types/ai-conversations";
import { aiResearchReply } from "./research-reply";
import { aiTurnText } from "./tools/execution";
import { aiAssistant } from "./agent";
import { workerDatabase } from "../../db/connection";
import { aiBind, aiHistory, aiFinish } from "../../domain/ai-conversations";

async function load(attempt: string, runId: string) {
  "use step";
  const db = workerDatabase();
  const reply = await aiBind(db, attempt, runId);
  if (!reply) throw new Error("Inactive chat attempt");
  return aiHistory(db, reply);
}
async function finish(
  attempt: string,
  runId: string,
  text?: string,
  failure?: AiFailure,
) {
  "use step";
  await aiFinish(workerDatabase(), attempt, runId, text, failure);
}

export async function aiAgentTurnWorkflow(
  attempt: string | { thread: string; job: string },
) {
  "use workflow";
  const runId = getWorkflowMetadata().workflowRunId;
  if (typeof attempt !== "string")
    return aiResearchReply(attempt.thread, attempt.job, runId);
  let failure: AiFailure = "workflow";
  try {
    const history = await load(attempt, runId);
    failure = "unknown";
    const result = await aiAssistant(attempt).stream({
      messages: await convertToModelMessages(history),
      writable: getWritable<ModelCallStreamPart>(),
    });
    const text = aiTurnText(result.steps);
    if (result.error) throw result.error;
    if (result.finishReason !== "stop" || !result.steps.at(-1)?.text.trim()) {
      failure = "truncated";
      throw new Error("Incomplete reply");
    }
    failure = "workflow";
    await finish(attempt, runId, text, failure);
  } catch (error) {
    if (failure === "unknown") failure = aiClassifyFailure(error);
    await finish(attempt, runId, undefined, failure);
    throw new Error("Chat reply failed (" + failure + ")");
  }
}
