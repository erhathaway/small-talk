/**
 * A “step” is a piece of work the Workflow SDK can run and retry on its own.
 * For example, if reading page 4 fails, the SDK can try that reading again
 * without asking for a fresh copy of every answer on pages 1 through 3.
 * A helper such as draft() runs inside its caller and shares its retries.
 *
 * The SDK saves what a step returns. We return small things like a page
 * count or a yes/no decision. We save the actual pictures and answers in the
 * run folder ourselves. A later step needs those files as well as the SDK
 * history, which is why this local runner uses the same disk throughout.
 *
 * A model’s answer is our first guess at what the page says. Before we can
 * use a number, we still need to find where it was printed and which report
 * it belongs to.
 *
 * To trace a result through the saved files, start with its page number. For
 * page 4, indexPdf saves the text and picture under pages/4/. The first
 * reader’s answer goes in slots/1/4.json. After comparing the readings,
 * verifyPage writes pages/4/candidate.json. That file records what we think
 * the page says, including any disagreements.
 *
 * If a result appears there but seems to be missing from document.json, look
 * in review.json. The page may have been set aside because we could read the
 * test but could not connect it to a particular sample.
 */

import { workerDatabase } from "../../db/connection";
import { bindExecution, finishExtraction } from "../../domain/extraction-jobs";
import { modelFailure } from "./retries";
import { readingUsage, summarizeUsage } from "./usage";
import type { Usage } from "../../types/extraction-run";
import { publish } from "./progress";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { getWorkflowMetadata, FatalError } from "workflow";

import { pdfJob, type PdfJob } from "../../types/pdf-workflow";
import {
  labReportExtractionSchema,
  labReportConsensusSchema,
  draftPageSchema,
} from "../../types/extraction";
import { visualReview, visualTarget } from "../../types/pdf-visual-review";
import { inventoryPage } from "./extract-page";
import { reviewPdfImage } from "./review-pdf-image";
import {
  getDocument,
  createCanvas,
  loadImage,
  inspectPage,
  extractWindow,
} from "./page";
import { pageConsensus } from "./page-consensus";
import { selectVisualTargets, compareReading } from "./visual";
import { continuationHeader, separateSubtitle } from "./evidence";
import { reconcile } from "./reconcile";
import { hash, read, save, bytesAt, exists } from "./artifacts";

const pageDir = (job: PdfJob, page: number) =>
  join(job.dir, "pages", String(page));

// Start with the original PDF every time. We need its text and pictures to
// check saved answers. Only a live run needs separate one-page PDFs to send
// to the AI.
export async function indexPdf(job: PdfJob) {
  "use step";
  if (!pdfJob.safeParse(job).success) throw new FatalError("Invalid PDF job");
  // The worker can start before the web request stores the SDK run ID.
  // Bind it here too, so closing the browser cannot strand an upload.
  if (
    job.extraction &&
    !(await bindExecution(
      workerDatabase(),
      job.extraction.id,
      getWorkflowMetadata().workflowRunId,
    ))
  )
    throw new FatalError("This extraction is no longer active");
  if (job.streamProgress && !job.extraction) {
    // For a batch, this is the child execution whose stream belongs to this PDF.
    await save(join(job.dir, "execution.json"), {
      id: getWorkflowMetadata().workflowRunId,
      started: Date.now(),
    });
  }
  await publish(job, { stage: "indexing" });
  const bytes = await bytesAt(job.file);
  // Two PDFs can have the same filename. The checksum is a fingerprint of the
  // file’s contents, so replacing the file would invalidate our old page
  // references.
  // Ordinary errors can trigger a retry. FatalError tells the SDK to stop
  // trying this step. Reading the wrong PDF again cannot make it the right
  // one.
  if (hash(bytes) !== job.sha256) throw new FatalError("PDF checksum mismatch");
  const task = getDocument({
    data: new Uint8Array(bytes),
    standardFontDataUrl: join(
      process.cwd(),
      "node_modules/pdfjs-dist/standard_fonts/",
    ),
  });
  try {
    const doc = await task.promise.catch((error: unknown) => {
      if (
        error instanceof Error &&
        ["InvalidPDFException", "PasswordException"].includes(error.name)
      )
        throw new FatalError("Invalid or password-protected PDF");
      throw error;
    });
    for (let page = 1; page <= doc.numPages; page++) {
      const dir = pageDir(job, page);
      const { canvas, fragments, geometry } = await inspectPage(
        await doc.getPage(page),
        page,
      );
      await save(join(dir, "index.json"), { fragments, geometry });
      await save(join(dir, "image.png"), canvas.toBuffer("image/png"));
      if (job.source.mode === "live")
        await save(join(dir, "page.pdf"), await extractWindow(doc, [page]));
    }
    await publish(job, { stage: "indexed", pages: doc.numPages });
    return doc.numPages;
  } finally {
    await task.destroy();
  }
}

// Each slot is one independent attempt to read this page. If slot 2 fails,
// look for its own saved answer first. Reusing slot 1’s answer would count
// the same opinion twice.
export async function extractSlot(job: PdfJob, page: number, slot: number) {
  "use step";
  // Slots are numbered from 1 in filenames and settings. JavaScript lists
  // start at 0, so slot 2 uses models[1]. For page 4 its answer lives in
  // slots/2/4.json, even if slot 1 uses the same model.
  const started = Date.now();
  await publish(job, { stage: "reading", page, slot });
  const model = job.models[slot - 1];
  const key = join("slots", String(slot), page + ".json");
  const path = join(job.dir, key);
  const { sha256, source } = job;
  let raw;
  // A step can finish writing its answer just before the SDK loses contact
  // with it. Check the file first to avoid paying twice on retry. If the
  // interruption happened before the write, a second charge is still
  // possible.
  if (await exists(path)) raw = await read(path);
  else if (source.mode === "replay") raw = await read(join(source.dir, key));
  else {
    const data = await bytesAt(join(pageDir(job, page), "page.pdf"));
    const reading = await inventoryPage(
      model,
      page,
      [page],
      data,
      [],
      true,
    ).catch(async (error) => {
      const reason = await modelFailure(job, page, slot, error);
      throw new FatalError("Page " + page + ", reader " + slot + ": " + reason);
    });
    raw = {
      model,
      slot,
      page,
      pages: [page],
      sha256,
      context: "layout",
      ...reading,
    };
  }
  // A perfectly readable answer for page 2 would still be wrong here if we
  // asked for page 1. Check the label on the saved answer as well as what is
  // inside it.
  const parsed = labReportExtractionSchema.safeParse(raw);
  if (
    !parsed.success ||
    parsed.data.model !== model ||
    parsed.data.sha256 !== sha256 ||
    parsed.data.slot !== slot ||
    parsed.data.page !== page ||
    parsed.data.pages.length !== 1
  )
    throw new FatalError("Invalid response for " + key);
  await save(path, raw);
  const usage = readingUsage(raw);
  await publish(job, {
    stage: "read",
    page,
    slot,
    elapsedMs: Date.now() - started,
    tokens: usage.tokens ?? undefined,
    cost: usage.cost ?? undefined,
  });
  return usage;
}
// Three retries after the initial request. A permanent failure stops sooner.
extractSlot.maxRetries = 3;

// Compare the readings and decide whether to ask about a detail in the
// picture. A return value of true means “take another look”. We decide which
// report owns the page later.
export async function verifyPage(job: PdfJob, page: number) {
  "use step";
  const dir = pageDir(job, page);
  const { fragments } = await read(join(dir, "index.json"));
  const slots = await Promise.all(
    job.models.map((_, i) =>
      read(join(job.dir, "slots", String(i + 1), page + ".json")),
    ),
  );
  // A candidate is the answer we want to check. “Glucose 70” is still a
  // candidate until we find 70 in the result column on the glucose row.
  const candidate =
    slots.length === 3
      ? pageConsensus(slots, job.sha256, page, fragments)
      : draft(slots[0], fragments);
  const header =
    page > 1
      ? continuationHeader(
          (await read(join(pageDir(job, page - 1), "index.json"))).fragments,
          fragments,
        )
      : [];
  const targets = selectVisualTargets(
    candidate.output.results,
    fragments,
    header,
  );
  await save(join(dir, "candidate.json"), candidate);
  await save(join(dir, "targets.json"), targets);
  await publish(job, { stage: "checked", page });
  return targets.length > 0;
}

// A draft has only one reader. We can still look for its answers in the PDF,
// but we cannot claim that two readers agreed on a note.
function draft(
  raw: unknown,
  fragments: Parameters<typeof separateSubtitle>[0],
) {
  const { output, ...source } = labReportExtractionSchema.parse(raw);
  for (const r of output.results)
    r.name = separateSubtitle(fragments, r.name, r.value)?.name ?? r.name;
  return draftPageSchema.parse({
    ...source,
    output,
    sources: [source],
    votes: [],
    notes: output.notes.map((item) => ({ item, slots: [1] })),
    history: output.history.map((item) => ({ item, slots: [1] })),
  });
}

// Ask about a specific entry, such as the unit beside the second glucose
// result. Wait for the reply before comparing it with the first answer.
export async function reviewImage(job: PdfJob, page: number) {
  "use step";
  const dir = pageDir(job, page);
  const started = Date.now();
  await publish(job, { stage: "reviewing", page });
  const targets = visualTarget
    .array()
    .parse(await read(join(dir, "targets.json")));
  const image = await bytesAt(join(dir, "image.png"));
  // The same PDF can look different after a change in how we draw it. Check
  // the exact picture the reader saw before reusing an old image review.
  const imageHash = hash(image);
  const { visualModel: model, sha256, source } = job;
  const path = join(job.dir, "images", page + ".json");
  let raw;
  if (await exists(path)) raw = await read(path);
  else if (source.mode === "replay")
    raw = await read(
      join(source.images ?? join(source.dir, "images"), page + ".json"),
    );
  else {
    try {
      raw = {
        model,
        page,
        sha256,
        imageHash,
        targets,
        ...(await reviewPdfImage(model, image, targets)),
      };
    } catch (error) {
      const reason = await modelFailure(job, page, undefined, error);
      // If the second reader fails, keep what we could confirm from the PDF
      // and record the failed request for review.
      await save(join(dir, "review.json"), {
        page,
        targets,
        error: reason,
      });
      return;
    }
  }
  if (
    raw?.model !== model ||
    raw.page !== page ||
    raw.sha256 !== sha256 ||
    raw.imageHash !== imageHash ||
    !isDeepStrictEqual(raw.targets, targets)
  )
    throw new FatalError("Image review mismatch for page " + page);
  const output = visualReview.parse(raw.output);
  await save(path, raw);
  const { output: layout } = await read(join(dir, "candidate.json"));
  await save(join(dir, "review.json"), {
    page,
    readings: targets.map((t) => compareReading(t, output, layout)),
  });
  const usage = readingUsage(raw);
  await publish(job, {
    stage: "reviewed",
    page,
    elapsedMs: Date.now() - started,
    tokens: usage.tokens ?? undefined,
    cost: usage.cost ?? undefined,
  });
  return usage;
}
// The optional second look has a smaller budget than a required reader.
reviewImage.maxRetries = 1;

// Put pages back in order, even if page 2 finished first. Read the saved
// pictures again to check chart markings. Keep pages with uncertain ownership
// in review.json, separate from the results.
export async function assembleDocument(
  job: PdfJob,
  count: number,
  reviews: number[],
  readings: Usage[][],
) {
  "use step";
  await publish(job, { stage: "assembling" });
  const pages = [];
  const single = job.models.length === 1;
  for (let n = 1; n <= count; n++) {
    const dir = pageDir(job, n);
    const { fragments, geometry } = await read(join(dir, "index.json"));
    const image = await loadImage(await bytesAt(join(dir, "image.png")));
    const canvas = createCanvas(image.width, image.height);
    canvas.getContext("2d").drawImage(image, 0, 0);
    const candidate = (
      single ? draftPageSchema : labReportConsensusSchema
    ).parse(await read(join(dir, "candidate.json")));
    pages.push({ ...candidate, fragments, geometry, canvas });
  }
  const { document, groups, unassigned } = reconcile(
    job.documentId,
    job.sha256,
    job.extraction?.version ?? 1,
    count,
    pages,
  );
  const visual = await Promise.all(
    reviews.map((n) => read(join(pageDir(job, n), "review.json"))),
  );
  await save(join(job.dir, "review.json"), { groups, unassigned, visual });
  await save(join(job.dir, single ? "draft.json" : "document.json"), document);
  if (job.streamProgress && !job.extraction)
    await save(join(job.dir, "completed.json"), {
      finished: Date.now(),
      usage: summarizeUsage(readings, groups),
      pages: count,
      reports: document.reports.length,
      issues:
        groups.reduce(
          (n, g) => n + g.issues.length + g.unmatchedNotes.length,
          0,
        ) + unassigned.length,
    });
  if (job.extraction) {
    const issues =
      unassigned.length > 0 ||
      groups.some((g) => g.issues.length || g.unmatchedNotes.length) ||
      // The model can respond successfully without resolving a symbol.
      visual.some(
        (v) =>
          v.error ||
          v.readings?.some(
            (r: { status: string }) => r.status === "unresolved",
          ),
      );
    await finishExtraction(
      workerDatabase(),
      job,
      getWorkflowMetadata().workflowRunId,
      document,
      issues,
    );
  }
  await publish(job, { stage: "saved" });
  return {
    pages: count,
    reports: document.reports.length,
    unassigned: unassigned.flatMap((u) => u.pages),
    imagePages: reviews,
    draft: single,
  };
}

// A failed version remains selectable without replacing a prior success.
export async function failProviderExtraction(job: PdfJob) {
  "use step";
  await finishExtraction(
    workerDatabase(),
    job,
    getWorkflowMetadata().workflowRunId,
  );
}
