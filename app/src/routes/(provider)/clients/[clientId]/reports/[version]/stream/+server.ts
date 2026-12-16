/** Only the scoped database lookup can supply a Workflow SDK execution ID.
 * Provider progress never includes model usage, retry reasons or diagnostics. */
import { dev } from "$app/env";
import { error } from "@sveltejs/kit";
import { z } from "zod";
import { clientReports } from "../../../../../../../../../domain/reports";
import { providerProgress } from "../../../../../../../../../types/extraction-run";
import { database } from "../../../../../../../lib/server/database";
import { progressStream } from "../../../../../../../lib/server/progress-stream";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params, request }) => {
  if (!locals.user?.provider) error(403);
  if (
    !z.uuid().safeParse(params.clientId).success ||
    !z.uuid().safeParse(params.version).success
  )
    error(404);
  const run = await clientReports(
    database(),
    locals.user,
    params.clientId,
  ).find(params.version);
  if (!run || run.storage !== (dev ? "local" : "blob")) error(404);
  // A fast job may have finished between the page load and this request.
  if (run.status !== "processing")
    return new Response("event: end\ndata: done\n\n", {
      headers: {
        "content-type": "text/event-stream",
        "cache-control": "no-store",
      },
    });
  if (!run.executionId) error(503);
  return progressStream(request, run.executionId, (event) =>
    providerProgress.parse(event),
  );
};
