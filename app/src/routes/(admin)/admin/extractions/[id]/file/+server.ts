/** Only allow specific files belonging to this run. Browser input never
 * supplies a storage path, even when the user inspects raw JSON. */
import { join } from "node:path";
import { artifactName } from "../../../../../../../../types/extraction-run";
import { error } from "@sveltejs/kit";
import {
  authorize,
  directory,
  record,
} from "../../../../../../lib/server/extractions";
import {
  bytesAt,
  exists,
} from "../../../../../../../../workflow/extract-lab-results-from-pdf/artifacts";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params, url }) => {
  authorize(locals);
  const item = await record(params.id);
  const name = url.searchParams.get("name") ?? "original.pdf";
  if (!artifactName.safeParse(name).success) error(404);
  const file = join(directory(item.id), name);
  if (!(await exists(file))) error(404, "No saved file for this selection.");
  return new Response(new Uint8Array(await bytesAt(file)), {
    headers: {
      "content-type":
        name === "original.pdf"
          ? "application/pdf"
          : name.endsWith(".png")
            ? "image/png"
            : "application/json",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; frame-ancestors 'self'",
      "cache-control": "private, no-store",
    },
  });
};
