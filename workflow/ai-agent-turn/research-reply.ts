// A completion wakes the conversational assistant with read-only evidence.
// Only retries of the claimed objectives may extend the batch.
import { sleep } from "workflow";
import { workerDatabase } from "../../db/connection";
import {
  aiClaimResearchReply,
  aiFinishResearchReply,
} from "../../domain/ai-research-replies";
import type { AiFailure } from "../../types/ai-conversations";
import { aiClassifyFailure } from "../ai-shared/failure";
import { aiTurnText } from "./tools/execution";
import { aiAssistant } from "./agent";

async function claim(thread: string, job: string, run: string) {
  "use step";
  return aiClaimResearchReply(workerDatabase(), thread, job, run);
}
async function finish(
  thread: string,
  run: string,
  outcome: { text: string } | { failure: AiFailure },
) {
  "use step";
  return aiFinishResearchReply(workerDatabase(), thread, run, outcome);
}

export async function aiResearchReply(
  thread: string,
  job: string,
  run: string,
) {
  let context = await claim(thread, job, run);
  // Yield while a receipt or earlier update commits, leaving the inbox free.
  while (context === "wait") {
    await sleep("2s");
    context = await claim(thread, job, run);
  }
  if (!context) return;
  let outcome: { text: string } | { failure: AiFailure };
  try {
    const result = await aiAssistant({ thread, run }).generate({
      prompt: JSON.stringify(context),
    });
    const text = aiTurnText(result.steps, true);
    const retryStarted = result.steps.some((step) =>
      step.toolResults.some(
        (tool) =>
          tool.toolName === "aiRetryTool" &&
          typeof tool.output === "object" &&
          tool.output !== null &&
          "status" in tool.output &&
          tool.output.status === "dispatched",
      ),
    );
    if (
      result.finishReason !== "stop" ||
      !result.text.trim() ||
      (context.final && !retryStarted && result.text.trim() === "SKIP")
    )
      outcome = { failure: "truncated" };
    else outcome = { text };
  } catch (error) {
    outcome = { failure: aiClassifyFailure(error) };
  }
  while ((await finish(thread, run, outcome)) === "wait") await sleep("2s");
}
