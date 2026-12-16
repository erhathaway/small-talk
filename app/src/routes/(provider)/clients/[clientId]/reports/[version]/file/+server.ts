/** Provider evidence is limited to the original PDF, page images and
 * geometry. Raw reader responses and diagnostic files stay private. */
import { dev } from "$app/env";
import { error } from "@sveltejs/kit";
import { join } from "node:path";
import { z } from "zod";
import { clientReports } from "../../../../../../../../../domain/reports";
import {
  bytesAt,
  exists,
  read,
  reportDirectory,
} from "../../../../../../../../../workflow/extract-lab-results-from-pdf/artifacts";
import { database } from "../../../../../../../lib/server/database";
import { pageIndex } from "../../../../../../../lib/source-row";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params, url }) => {
  if (!locals.user?.provider) error(403);
  if (
    !z.uuid().safeParse(params.clientId).success ||
    !z.uuid().safeParse(params.version).success
  )
    error(404);
  const name = url.searchParams.get("name") ?? "original.pdf";
  const original = name === "original.pdf";
  if (!original && !/^pages\/[1-9]\d*\/(image\.png|index\.json)$/.test(name))
    error(404);
  const run = await clientReports(
    database(),
    locals.user,
    params.clientId,
  ).find(params.version);
  if (
    !run ||
    run.storage !== (dev ? "local" : "blob") ||
    (!original && !run.result)
  )
    error(404);
  const path = join(
    reportDirectory(run.documentId, dev),
    original ? "" : run.id,
    name,
  );
  if (!(await exists(path))) error(404);
  const index = name.endsWith(".json");
  return new Response(
    index
      ? JSON.stringify(pageIndex.parse(await read(path)))
      : new Uint8Array(await bytesAt(path)),
    {
      headers: {
        "content-type": original
          ? "application/pdf"
          : index
            ? "application/json"
            : "image/png",
        "content-security-policy": "default-src 'none'; frame-ancestors 'self'",
        "x-content-type-options": "nosniff",
        "cache-control": "private, no-store",
      },
    },
  );
};
