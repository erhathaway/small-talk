/**
 * Start a fresh paid extraction from a reviewed sample or a synthetic
 * upload. Returning to a URL only reads the saved run, even after refresh.
 */
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { error, fail, redirect } from "@sveltejs/kit";
import { start } from "workflow/api";
import { z } from "zod";
import {
  authorize,
  directory,
  history,
  index,
  record,
} from "../../../../../lib/server/extractions";
import { samples } from "../../../../../../../fixtures/labcorp/samples";
import { pdfJob } from "../../../../../../../types/pdf-workflow";
import { extractionRun } from "../../../../../../../types/extraction-run";
import {
  reportTable,
  summarizeReview,
} from "../../../../../lib/server/extraction-results";
import { dev } from "$app/env";
import { extractLabResultsFromPdf } from "../../../../../../../workflow/extract-lab-results-from-pdf/workflow";
import { extractBatch } from "../../../../../../../workflow/extract-lab-results-from-pdf/batch";
import {
  bytesAt,
  hash,
  read,
  save,
} from "../../../../../../../workflow/extract-lab-results-from-pdf/artifacts";
import type { Actions, PageServerLoad } from "./$types";

// Vite embeds reviewed samples in the server bundle. They never need a
// public upload URL or a checkout on the deployed function's filesystem.
const files = import.meta.glob<string>(
  "../../../../../../../fixtures/labcorp/reports/*.pdf",
  { query: "?inline", import: "default", eager: true },
);
const models = Array.from(
  { length: 3 },
  (_, i) =>
    process.env["AI_MODEL_EXTRACTION_" + (i + 1)] || "openai/gpt-6-luna",
);
const visualModel =
  process.env.AI_MODEL_VISUAL_REVIEW || "openai/gpt-6.3-astra";

export const load: PageServerLoad = async ({ locals, params }) => {
  authorize(locals);
  const runs = await history();
  const selected = params.extractionId
    ? runs.find((r) => r.id === params.extractionId)
    : runs[0];
  if (params.extractionId && !selected) error(404, "Run not found.");
  let document = null;
  let review: ReturnType<typeof summarizeReview> = {
    issues: [],
    imagePages: [],
    imageResponses: [],
  };
  if (selected?.summary) {
    const dir = directory(selected.id);
    const [output, diagnostics] = await Promise.all([
      read(
        join(
          dir,
          selected.models.length === 1 ? "draft.json" : "document.json",
        ),
      ),
      read(join(dir, "review.json")),
    ]);
    const { reports, issues } = reportTable(output);
    document = { reports };
    review = summarizeReview(diagnostics);
    review.issues.push(...issues);
  }
  return {
    runs,
    selected,
    document,
    ...review,
    models,
    visualModel,
    fixtures: samples.map(({ id, name }) => ({
      id,
      name: name.replaceAll("-", " "),
    })),
  };
};

const settings = z.object({
  source: z.string().min(1),
  slots: z.enum(["1", "3"]),
  pages: z.coerce.number().int().min(1).max(16),
  concurrency: z.coerce.number().int().min(1).max(samples.length),
});

export const actions: Actions = {
  default: async ({ locals, request }) => {
    const user = authorize(locals);
    if (dev && !process.env.AI_GATEWAY_API_KEY)
      return fail(503, {
        message:
          "Set AI_GATEWAY_API_KEY in .env.local and restart the dev server.",
      });
    const form = await request.formData();
    const parsed = settings.safeParse(Object.fromEntries(form));
    if (!parsed.success)
      return fail(400, {
        message: "Check the source and concurrency settings.",
      });
    const { source, slots, pages, concurrency } = parsed.data;
    const inputs: { name: string; fixture?: string; bytes: Buffer }[] = [];
    if (source === "upload") {
      const file = form.get("pdf");
      if (!(file instanceof File) || !file.size || file.size > 4_000_000)
        return fail(400, { message: "Choose a synthetic PDF up to 4 MB." });
      inputs.push({
        name: file.name,
        bytes: Buffer.from(await file.arrayBuffer()),
      });
    } else if (source.startsWith("again:")) {
      const previous = await record(source.slice(6));
      const bytes = await bytesAt(join(directory(previous.id), "original.pdf"));
      if (hash(bytes) !== previous.sha256)
        error(409, "The saved PDF has changed.");
      inputs.push({ name: previous.name, fixture: previous.fixture, bytes });
    } else {
      for (const sample of samples.filter(
        (s) => source === "all" || source === s.id,
      )) {
        const name = sample.id + "-" + sample.name + ".pdf";
        const uri = Object.entries(files).find(([path]) =>
          path.endsWith("/" + name),
        )?.[1];
        if (!uri) error(500, "Fixture unavailable.");
        const bytes = Buffer.from(uri.split(",")[1], "base64");
        if (hash(bytes) !== sample.sha256)
          error(500, "Fixture checksum mismatch.");
        inputs.push({
          name: sample.name.replaceAll("-", " "),
          fixture: sample.id,
          bytes,
        });
      }
    }
    if (
      !inputs.length ||
      inputs.some((i) => i.bytes.subarray(0, 5).toString() !== "%PDF-")
    )
      return fail(400, { message: "Select a valid PDF or fixture." });
    const jobs = await Promise.all(
      inputs.map(async (input) => {
        const documentId = randomUUID();
        const dir = directory(documentId);
        const file = join(dir, "original.pdf");
        await save(file, input.bytes);
        return pdfJob.parse({
          documentId,
          dir,
          file,
          sha256: hash(input.bytes),
          models: models.slice(0, Number(slots)),
          visualModel,
          pageConcurrency: pages,
          streamProgress: true,
          source: { mode: "live" },
        });
      }),
    );
    const created = new Date().toISOString();
    const run =
      jobs.length === 1
        ? await start(extractLabResultsFromPdf, [jobs[0]])
        : await start(extractBatch, [jobs, concurrency]);
    await Promise.all(
      jobs.map((job, i) =>
        save(
          join(index, job.documentId + ".json"),
          extractionRun.parse({
            id: job.documentId,
            created,
            launchId: run.runId,
            name: inputs[i].name,
            fixture: inputs[i].fixture,
            sha256: job.sha256,
            models: job.models,
            visualModel,
            pageConcurrency: pages,
            concurrency,
            createdBy: user.id,
          }),
        ),
      ),
    );
    redirect(303, "/admin/extractions/" + jobs[0].documentId);
  },
};
