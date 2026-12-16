/** Forward the selected child run only. Closing the view stops the
 * browser subscription. The SDK retains events for later connections. */
import { progressStream } from "../../../../../../lib/server/progress-stream";
import {
  authorize,
  directory,
  record,
} from "../../../../../../lib/server/extractions";
import { read } from "../../../../../../../../workflow/extract-lab-results-from-pdf/artifacts";
import { join } from "node:path";
import { execution } from "../../../../../../../../types/extraction-run";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params, request }) => {
  authorize(locals);
  const item = await record(params.id);
  const child = execution.parse(
    await read(join(directory(item.id), "execution.json")),
  );
  return progressStream(request, child.id, (event) => event);
};
