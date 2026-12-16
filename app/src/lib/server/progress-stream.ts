/** SSE IDs are one-based. The last ID the browser received is the zero-based
 * index of its next SDK event. Keep one frame per event, even on retries. */
import { getRun } from "workflow/api";
import type { Progress } from "../../../../types/extraction-run";

export function progressStream(
  request: Request,
  executionId: string,
  project: (event: Progress) => unknown,
) {
  // EventSource supplies this header on a network reconnect. Reject
  // negative offsets because the SDK interprets them relative to the end.
  const after = Number(request.headers.get("last-event-id"));
  let position = Number.isSafeInteger(after) && after > 0 ? after : 0;
  const stream = getRun(executionId).getReadable<Progress>({
    startIndex: position,
  });
  // Project before serialization. A provider never receives the admin
  // event, even when the browser reconnects to a replay of old messages.
  const events = stream
    .pipeThrough(
      new TransformStream<Progress, string>({
        transform(value, controller) {
          controller.enqueue(
            "id: " +
              ++position +
              "\ndata: " +
              JSON.stringify(project(value)) +
              "\n\n",
          );
        },
        flush(controller) {
          controller.enqueue("event: end\ndata: done\n\n");
        },
      }),
    )
    .pipeThrough(new TextEncoderStream());
  return new Response(events, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-store, no-transform",
    },
  });
}
