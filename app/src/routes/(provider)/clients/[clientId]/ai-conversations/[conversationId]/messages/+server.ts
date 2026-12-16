// Commit the reservation before contacting the inbox. Repeated delivery
// uses the same attempt and can only attach to the original child.
import { error } from "@sveltejs/kit";
import { dev } from "$app/env";
import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import {
  aiScope,
  aiTurnResponse,
} from "../../../../../../../lib/server/ai-chat";
import { aiQuestion } from "../../../../../../../../../types/ai-conversations";
import { aiConversationWorkflow } from "../../../../../../../../../workflow/ai-conversation/workflow";
import {
  aiInbox,
  aiToken,
} from "../../../../../../../../../workflow/ai-conversation/inbox";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async (event) => {
  const conversations = await aiScope(event);
  const id = event.params.conversationId;
  const parsed = aiQuestion.safeParse(
    await event.request.json().catch(() => null),
  );
  if (!parsed.success) error(400, "Expected one question.");
  if (dev && !process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN)
    error(
      503,
      event.locals.user?.admin
        ? "Set AI_GATEWAY_API_KEY in .env.local and restart the development server."
        : "Chat is unavailable.",
    );
  const reply = await conversations.reserve(id, parsed.data);
  if (!reply) error(404);
  if (
    typeof reply === "string" ||
    !reply.attemptId ||
    reply.status === "interrupted"
  )
    error(409, "Reload the conversation before sending again.");
  if (reply.runId) return aiTurnResponse(reply.runId, reply.id);
  const token = aiToken(id);
  try {
    await start(aiConversationWorkflow, [id], { hook: { token } });
  } catch (cause) {
    if (!HookConflictError.is(cause)) throw cause;
  }
  await aiInbox.resume(token, {
    type: "user.message",
    attemptId: reply.attemptId,
  });
  // Allow up to 10 seconds for cold workflow startup. Back off to four
  // reads per second and leave generation independent of the request.
  const deadline = Date.now() + 10000;
  let delay = 40;
  while (Date.now() < deadline) {
    const current = await conversations.reply(id, reply.id);
    if (!current) error(404);
    if (current.runId) return aiTurnResponse(current.runId, current.id);
    await new Promise((resolve) => setTimeout(resolve, delay));
    delay = Math.min(250, delay * 2);
  }
  error(503, "The reply is starting. Reopen this conversation to reconnect.");
};
