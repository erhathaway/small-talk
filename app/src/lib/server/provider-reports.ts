/** Only the server chooses storage keys, the three models and workflow
 * settings. A browser may select an authorized version by its public ID. */
import { error } from "@sveltejs/kit";
import { dev } from "$app/env";
import { join } from "node:path";
import { z } from "zod";
import { start } from "workflow/api";
import { database } from "./database";
import {
  bindExecution,
  cleanDeletedFiles,
  queuedUploads,
  finishExtraction,
} from "../../../../domain/extraction-jobs";
import type { ReportReservation } from "../../../../types/client";
import { pdfJob } from "../../../../types/pdf-workflow";
import { extractLabResultsFromPdf } from "../../../../workflow/extract-lab-results-from-pdf/workflow";
import {
  reportDirectory,
  removeReportFiles,
  save,
} from "../../../../workflow/extract-lab-results-from-pdf/artifacts";

// The SDK stores its input for replay. Pass storage keys and version IDs,
// never a multi-megabyte file, credentials or the client's profile.
export async function launch(
  { document, run }: ReportReservation,
  bytes?: Uint8Array,
) {
  const dir = reportDirectory(document.id, document.storage === "local");
  const job = pdfJob.parse({
    streamProgress: true,
    documentId: document.id,
    sha256: document.sha256,
    file: join(dir, "original.pdf"),
    dir: join(dir, run.id),
    extraction: { id: run.id, version: run.version },
    models: [1, 2, 3].map(
      (i) => process.env["AI_MODEL_EXTRACTION_" + i] || "openai/gpt-6-luna",
    ),
    visualModel: process.env.AI_MODEL_VISUAL_REVIEW || "openai/gpt-6.3-astra",
    source: { mode: "live" },
  });
  // Only a first upload supplies bytes. A failed write leaves nothing to
  // reprocess, whereas a launch failure still has a usable original.
  if (bytes) {
    try {
      await save(job.file, bytes);
    } catch {
      return "upload-failed";
    }
  }
  let started;
  try {
    started = await start(extractLabResultsFromPdf, [job]);
  } catch (cause) {
    // No run ID is available when start throws. Leave enough detail to
    // correlate the request with Vercel logs without logging a PDF, URL,
    // credential, or the SDK's potentially sensitive response body.
    const failure = z
      .object({
        name: z
          .string()
          .regex(/^[A-Za-z]+Error$/)
          .catch("Error"),
        code: z
          .string()
          .regex(/^[A-Z0-9_]{1,64}$/)
          .optional()
          .catch(undefined),
        status: z.number().int().optional().catch(undefined),
      })
      .safeParse(cause);
    console.error("Could not start PDF extraction", {
      versionId: run.id,
      ...failure.data,
    });
    await finishExtraction(database(), job, null);
    return "failed";
  }
  await bindExecution(database(), run.id, started.runId);
  return "started";
}

// Rows have already been deleted when this runs. Only the matching store
// can clear queued files. A partial failure must not suggest that the
// provider can still open or restore the deleted records.
export async function cleanup(
  scope:
    | { id: string; storage: string }[]
    | { providerId: string; clientId?: string },
) {
  const storage = dev ? "local" : "blob";
  try {
    const uploads = Array.isArray(scope)
      ? scope
      : await queuedUploads(database(), scope);
    await cleanDeletedFiles(
      database(),
      storage,
      (id) => removeReportFiles(id, dev),
      uploads.map((upload) => upload.id),
    );
    if (uploads.some((upload) => upload.storage !== storage))
      throw new Error("Other storage environment");
  } catch {
    error(
      503,
      "Database records were removed. Private file cleanup is still pending.",
    );
  }
}
