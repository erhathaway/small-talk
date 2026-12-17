// Restore saved messages separately from a running child's stream.
import { error, json } from "@sveltejs/kit";
import { getRun } from "workflow/api";
import { database } from "../../../../../../lib/server/database";
import { aiFinish } from "../../../../../../../../domain/ai-conversations";
import { aiScope } from "../../../../../../lib/server/ai-chat";
import type { RequestHandler } from "./$types";
export const GET: RequestHandler = async (event) => {
  const conversations = await aiScope(event);
  const thread = await conversations.load(event.params.conversationId);
  if (!thread) error(404);
  // Cancellation can bypass the child's catch block. Only a confirmed
  // terminal status can release a pending reply after a worker failure.
  if (thread.active?.runId) {
    const { runId, replyId } = thread.active;
    const status = await getRun(runId).status.catch(() => null);
    if (
      status === "failed" ||
      status === "cancelled" ||
      status === "completed"
    ) {
      const row = await conversations.reply(thread.id, replyId);
      if (row?.attemptId && status !== "completed")
        await aiFinish(
          database(),
          row.attemptId,
          runId,
          undefined,
          status === "cancelled" ? "cancelled" : "workflow",
        );
      const saved = await conversations.load(thread.id);
      if (!saved) error(404);
      return json(saved);
    }
  }
  return json(thread);
};
