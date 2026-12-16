// A supplied run ID is valid only for the authorized active reply.
import { error } from "@sveltejs/kit";
import {
  aiScope,
  aiTurnResponse,
} from "../../../../../../../../../lib/server/ai-chat";
import type { RequestHandler } from "./$types";
export const GET: RequestHandler = async (event) => {
  const thread = await (await aiScope(event)).load(event.params.conversationId);
  if (!thread) error(404);
  if (!thread.active) return new Response(null, { status: 204 });
  if (thread.active.runId !== event.params.runId) error(404);
  return aiTurnResponse(
    thread.active.runId,
    thread.active.replyId,
    Number(event.url.searchParams.get("startIndex") ?? 0),
  );
};
