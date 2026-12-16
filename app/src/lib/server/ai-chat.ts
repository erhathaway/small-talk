// All thread routes share the session check and a client-scoped domain API.
import { error, type RequestEvent } from "@sveltejs/kit";
import { z } from "zod";
import { getRun } from "workflow/api";
import {
  createModelCallToUIChunkTransform,
  type ModelCallStreamPart,
} from "@ai-sdk/workflow";
import { createUIMessageStreamResponse, type UIMessageChunk } from "ai";
import { aiConversations } from "../../../../domain/ai-conversations";
import { getClient } from "../../../../domain/access";
import { database } from "./database";

export async function aiScope({ locals, params }: RequestEvent) {
  const user = locals.user;
  if (!user?.provider) error(403);
  const clientId = params.clientId;
  if (
    !clientId ||
    !z.uuid().safeParse(clientId).success ||
    (params.conversationId &&
      !z.uuid().safeParse(params.conversationId).success)
  )
    error(404);
  const db = database();
  if (!(await getClient(db, user, clientId))) error(404);
  return aiConversations(db, user, clientId);
}

// A cursor counts UI chunks. Rebuild them from the raw stream so reconnects
// can skip already delivered chunks without losing model-to-UI state.
export function aiTurnResponse(runId: string, replyId: string, cursor = 0) {
  if (!Number.isSafeInteger(cursor) || cursor < 0) error(400);
  const stream = getRun(runId)
    .getReadable<ModelCallStreamPart>({ startIndex: 0 })
    .pipeThrough(createModelCallToUIChunkTransform({ uiStartIndex: cursor }))
    .pipeThrough(
      new TransformStream<UIMessageChunk, UIMessageChunk>({
        transform(chunk, controller) {
          if (
            chunk.type === "tool-output-error" ||
            chunk.type === "tool-input-error"
          ) {
            controller.enqueue({
              ...chunk,
              errorText: "The research tool failed.",
            });
          } else if (chunk.type === "error")
            controller.enqueue({
              type: "error",
              errorText: "The reply was interrupted.",
            });
          else
            controller.enqueue(
              chunk.type === "start" ? { ...chunk, messageId: replyId } : chunk,
            );
        },
      }),
    );
  return createUIMessageStreamResponse({
    stream,
    headers: { "x-workflow-run-id": runId },
  });
}
