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
import { aiAnswer } from "./evidence";
import { aiReadContext } from "./tools/client";
import type { AiEvidence } from "../../types/ai-labs";
import { aiAssistant } from "./agent";

async function claim(thread: string, job: string, run: string) {
  "use step";
  return aiClaimResearchReply(workerDatabase(), thread, job, run);
}
async function finish(
  thread: string,
  run: string,
  outcome: { text: string; evidence?: AiEvidence } | { failure: AiFailure },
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
  let outcome: { text: string; evidence?: AiEvidence } | { failure: AiFailure };
  try {
    const { selected, ...batch } = context;
    const overview = await aiReadContext(thread, "overview", selected);
    const result = await aiAssistant(
      { thread, run },
      thread,
      selected,
    ).generate({
      prompt: JSON.stringify({ ...batch, overview }),
    });
    const { text, evidence } = aiAnswer(result.steps, true);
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
    else outcome = { text, evidence };
  } catch (error) {
    outcome = { failure: aiClassifyFailure(error) };
  }
  while ((await finish(thread, run, outcome)) === "wait") await sleep("2s");
}
