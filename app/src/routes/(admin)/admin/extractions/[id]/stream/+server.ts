/** Forward the selected child run only. A browser disconnect cancels this
 * reader, while the SDK keeps running and retaining events for reconnects. */
import { getRun } from "workflow/api";
import {
  authorize,
  directory,
  record,
} from "../../../../../../lib/server/extractions";
import { read } from "../../../../../../../../workflow/extract-lab-results-from-pdf/artifacts";
import { join } from "node:path";
import {
  execution,
  type Progress,
} from "../../../../../../../../types/extraction-run";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params, request }) => {
  authorize(locals);
  const item = await record(params.id);
  const child = execution.parse(
    await read(join(directory(item.id), "execution.json")),
  );
  const after = Number(request.headers.get("last-event-id"));
  let position = Number.isSafeInteger(after) && after > 0 ? after : 0;
  const stream = getRun(child.id).getReadable<Progress>({
    startIndex: position,
  });
  const events = stream
    .pipeThrough(
      new TransformStream<Progress, string>({
        transform(value, controller) {
          controller.enqueue(
            "id: " + ++position + "\ndata: " + JSON.stringify(value) + "\n\n",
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
};
