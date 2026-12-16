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
  // Keep the cursor aligned on reconnect. Replace private tool outputs
  // and hold numeric prose until the authorized saved answer is ready.
  let index = 0;
  let hold = false;
  const stream = getRun(runId)
    .getReadable<ModelCallStreamPart>({ startIndex: 0 })
    .pipeThrough(createModelCallToUIChunkTransform())
    .pipeThrough(
      new TransformStream<UIMessageChunk, UIMessageChunk>({
        transform(chunk, controller) {
          if (chunk.type === "text-delta" && /\d/.test(chunk.delta))
            hold = true;
          if (
            chunk.type === "tool-input-start" &&
            /Lab|Observations|Reports|Evidence|Pdf/.test(chunk.toolName)
          )
            hold = true;
          if (index++ < cursor) return;
          if (chunk.type === "text-delta" && hold)
            return controller.enqueue({ ...chunk, delta: "" });
          if (chunk.type === "tool-output-available")
            return controller.enqueue({ ...chunk, output: { received: true } });
          if (
            chunk.type === "tool-output-error" ||
            chunk.type === "tool-input-error"
          ) {
            controller.enqueue({
              ...chunk,
              errorText: "The tool failed.",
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
