// Workspace notices reveal status and a destination, never search content.
import { json, error } from "@sveltejs/kit";
import { aiFinishResearchReply } from "../../../../../../domain/ai-research-replies";
import { getRun } from "workflow/api";
import {
  aiResearchNotices,
  aiResearchRecovery,
  aiSaveResearch,
  aiSaveSummary,
} from "../../../../../../domain/ai-research";
import {
  aiInbox,
  aiToken,
} from "../../../../../../workflow/ai-conversation/inbox";
import { database } from "../../../../lib/server/database";
import type { RequestHandler } from "./$types";
export const GET: RequestHandler = async ({ locals }) => {
  if (!locals.user?.provider) error(403);
  const db = database();
  const outstanding = await aiResearchRecovery(db, locals.user);
  for (const job of outstanding) {
    // Cancellation bypasses the assistant's catch block. Release its
    // claim so later researchers can still supply a final answer.
    if (job.replyPending && job.replyRunId) {
      const state = await getRun(job.replyRunId).status.catch(() => null);
      if (state === "cancelled" || state === "failed")
        await aiFinishResearchReply(db, job.conversationId, job.replyRunId, {
          failure: state === "cancelled" ? "cancelled" : "workflow",
        });
    }
    let status = job.status;
    if (job.runId && status !== "failed") {
      // A lookup outage is inconclusive. Cancellation can bypass the worker's
      // error handler and leave a search or its summary waiting indefinitely.
      const state = await getRun(job.runId).status.catch(() => null);
      if (state === "cancelled" || state === "failed") {
        const reason = state === "cancelled" ? "cancelled" : "workflow";
        const row = await aiSaveResearch(db, job.id, job.runId, reason);
        if (!row) continue;
        status = row.status;
        if (status === "completed")
          await aiSaveSummary(db, job.id, job.runId, {
            summaryFailure: reason,
          });
      }
    }
    if (!job.acknowledged && (status === "failed" || status === "completed")) {
      // Replay only the notification. Saved findings remain available if the
      // coordinator is between runs and its hook cannot yet receive events.
      await aiInbox
        .resume(aiToken(job.conversationId), {
          type: status === "failed" ? "research.failed" : "research.completed",
          jobId: job.id,
        })
        .catch(() => undefined);
    }
  }
  return json(await aiResearchNotices(db, locals.user));
};
