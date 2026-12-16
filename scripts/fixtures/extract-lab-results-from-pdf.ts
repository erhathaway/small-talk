/**
 * Run the full workflow on one or more sample PDFs. Choose a live run to pay
 * for new readings or replay to use answers already saved on this computer.
 *
 * Use the printed timestamp to find the output folder or repeat a run. Use
 * the separate workflow ID to look up which steps ran in the SDK inspector.
 *
 *   bun run fixtures:extract-lab-results-from-pdf labcorp 322000 --live --slots 3
 *
 * This makes three paid requests per page plus any requested image checks.
 * Replace --live with --replay followed by the saved timestamp to run
 * offline. Leaving out --slots 3 gives one reading per page and a draft.
 *
 * Replace 322000 with --all to run up to four PDFs together. Use
 * --concurrency 1 to finish one PDF before starting the next. Each PDF can
 * still read four pages at once by default. Use --page-concurrency 2 to
 * read two at a time, even when running a single PDF. The two limits
 * multiply: four PDFs with four pages and three readers allow 48 calls.
 *
 * Look under outputs/extract-lab-results-from-pdf/labcorp/322000/ for that
 * timestamp. Start with document.json or draft.json, then check review.json
 * for results that could not safely be assigned to a report. The experiment
 * commands use their own folders and timestamps.
 */

import { join } from "node:path";
import { parseArgs } from "node:util";
import { samples } from "../../fixtures/labcorp/samples";
import { pdfJob, runStamp } from "../../types/pdf-workflow";
import {
  hash,
  save,
  read,
} from "../../workflow/extract-lab-results-from-pdf/artifacts";

const [set, id, ...args] = Bun.argv.slice(2);
const {
  values: {
    slots,
    live,
    replay,
    images,
    concurrency,
    "page-concurrency": pageLimit,
  },
} = parseArgs({
  args,
  options: {
    concurrency: { type: "string", default: "4" },
    "page-concurrency": { type: "string" },
    slots: { type: "string", default: "1" },
    live: { type: "boolean" },
    replay: { type: "string" },
    images: { type: "string" },
  },
});
// Reject invalid limits before starting the listener or paying for a page.
// Let the job schema supply the page limit when the flag is omitted.
const pageConcurrency = pdfJob.shape.pageConcurrency.safeParse(
  pageLimit === undefined ? undefined : Number(pageLimit),
);
// A single timestamp can cover several PDFs. During an offline --all run,
// each sample must have its own answers under that same timestamp.
const selected = samples.filter((s) => s.id === id || id === "--all");
if (
  set !== "labcorp" ||
  !selected.length ||
  !/^[1-9]\d*$/.test(concurrency) ||
  !Number.isSafeInteger(Number(concurrency)) ||
  !pageConcurrency.success ||
  (pageLimit !== undefined && !/^[1-9]\d*$/.test(pageLimit)) ||
  !["1", "3"].includes(slots) ||
  Boolean(live) === (replay !== undefined) ||
  (images !== undefined && (!replay || !runStamp.safeParse(images).success)) ||
  (replay !== undefined && !runStamp.safeParse(replay).success)
)
  throw Error(
    "Usage: fixtures:extract-lab-results-from-pdf labcorp <id|--all> [--slots 1|3] [--concurrency <pdfs>] [--page-concurrency <pages>] (--live | --replay <run> [--images <legacy-image-run>])",
  );
if (live && !process.env.AI_GATEWAY_API_KEY)
  throw Error("Set AI_GATEWAY_API_KEY in .env.local");

const root = join(import.meta.dir, "../..");
const workers = Math.min(Number(concurrency), selected.length);
const fileFor = (sample: (typeof samples)[number]) =>
  join(
    root,
    "fixtures",
    set,
    "reports",
    sample.id + "-" + sample.name + ".pdf",
  );
// File size is a rough hint. Starting large reports early gives the smaller
// ones time to finish while a long report is still being read.
if (workers > 1)
  selected.sort(
    (a, b) => Bun.file(fileFor(b)).size - Bun.file(fileFor(a)).size,
  );
const runId = new Date().toISOString().replaceAll(":", "-");
const action = "extract-lab-results-from-pdf";
const bundle = join(root, ".well-known/workflow/v1");
// The package command runs build-workflow.ts first. It turns the marked
// functions into runnable code and writes a directory of names called a
// manifest. Look up the workflow ID there so the SDK starts the compiled
// version of the function.
const manifest = await read(join(bundle, "manifest.json"));
const { workflowId } =
  manifest.workflows["workflow/" + action + "/workflow.ts"]
    .extractLabResultsFromPdf;
// Make a fingerprint of the instructions and expected answer formats. If
// either changes, old answers may no longer fit. Changing how we check the
// answers should still let us reuse them for free.
const fingerprint = hash(
  JSON.stringify(
    await Promise.all(
      [
        `workflow/${action}/extract-page.ts`,
        `workflow/${action}/review-pdf-image.ts`,
        "types/pdf-page-extraction.ts",
        "types/pdf-visual-review.ts",
      ].map(async (f) => {
        // Ignore the file header and preserve import paths used by saved runs.
        const source = await Bun.file(join(root, f)).text();
        return source
          .replace(/^\/\*\*[\s\S]*?\*\/\s*/, "")
          .replace('from "../../types/', 'from "../types/')
          .replace(
            'from "../types/pdf-page-extraction"',
            'from "../types/pdf-coverage"',
          );
      }),
    ),
  ),
);

// The SDK runs the workflow instructions in a separate JavaScript
// environment. It controls the clock there so a date stays the same when it
// retraces a run. Bun blocks the clock change in the default environment, so
// we use QuickJS.
//
// “local” keeps the SDK’s job history and queue on this computer. Turn off
// automatic recovery of old jobs so starting an offline check cannot restart
// a half-finished paid request. This setting leaves retries within the new
// run alone.
process.env.WORKFLOW_VM = "quickjs";
process.env.WORKFLOW_TARGET_WORLD = "local";
process.env.WORKFLOW_LOCAL_RECOVER_ACTIVE_RUNS = "0";
const { POST } = await import(join(bundle, "flow.mjs"));
// The SDK sends each step back to this program over a temporary local
// connection. Only this computer can reach it, and we close it on exit.
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  idleTimeout: 0,
  fetch(req) {
    if (
      req.method === "POST" &&
      new URL(req.url).pathname === "/.well-known/workflow/v1/flow"
    )
      return POST(req);
    return new Response(null, { status: 404 });
  },
});
process.env.WORKFLOW_LOCAL_BASE_URL = server.url.origin;
console.log(
  runId,
  slots === "1" ? "draft" : "consensus",
  live ? "live" : "offline",
  "PDF concurrency",
  workers,
  "page concurrency",
  pageConcurrency.data,
);
try {
  const { start } = await import("workflow/api");
  async function runSample(sample: (typeof samples)[number]) {
    const path = (name: string, stamp: string) =>
      join(root, "outputs", name, set, sample.id, stamp);
    const dir = path(action, runId);
    // Older experiments saved page and image readings under different
    // commands. Only an explicit image run selects this two-directory import.
    const source = replay
      ? {
          mode: "replay",
          dir: path(images ? "check-pdf-completeness" : action, replay),
          images: images ? path("review-pdf-images", images) : undefined,
        }
      : { mode: "live" };
    if (
      replay &&
      !images &&
      (await read(join(path(action, replay), "run.json"))).fingerprint !==
        fingerprint
    )
      throw Error("Extraction prompt or schema changed");
    // The workflow gets a file path and settings for one PDF. Keep Labcorp
    // filenames here so the workflow itself does not need to know how a
    // particular lab names its files.
    const job = pdfJob.parse({
      documentId: sample.id,
      pageConcurrency: pageConcurrency.data,
      file: fileFor(sample),
      dir,
      sha256: sample.sha256,
      models: Array.from(
        { length: Number(slots) },
        (_, i) =>
          process.env["AI_MODEL_EXTRACTION_" + (i + 1)] || "openai/gpt-6-luna",
      ),
      visualModel: process.env.AI_MODEL_VISUAL_REVIEW || "openai/gpt-6.3-astra",
      source,
    });
    // start hands the SDK one PDF to process. The workflow ID names the
    // instructions that all PDFs share. The returned run ID names this
    // particular trip through them. At this point the PDF may still be
    // unread.
    const run = await start({ workflowId }, [job]);
    console.log(sample.id, run.runId);
    const meta = { ...job, runId: run.runId, fingerprint, reasoning: "high" };
    const file = join(dir, "run.json");
    await save(file, { ...meta, status: "running" });
    try {
      // This worker stays with the PDF until the SDK returns its summary.
      const result = await run.returnValue;
      await save(file, { ...meta, status: "completed", result });
      console.log(sample.id, result);
    } catch (err) {
      await save(file, { ...meta, status: "failed" });
      throw err;
    }
  }
  // Each worker takes the next PDF as soon as it finishes its own. Taking
  // a sample happens before the await, so two workers cannot claim it.
  // On failure stop starting new paid jobs, but keep the listener open
  // until every PDF already in flight has saved its result or failure.
  const failures: Error[] = [];
  async function worker() {
    while (!failures.length) {
      const sample = selected.shift();
      if (!sample) return;
      try {
        await runSample(sample);
      } catch (cause) {
        failures.push(
          new Error("Extraction failed for " + sample.id, { cause }),
        );
      }
    }
  }
  await Promise.all(Array.from({ length: workers }, worker));
  if (failures.length)
    throw new AggregateError(failures, "PDF extraction failed");
} finally {
  // The SDK can publish a result before its last local HTTP request returns.
  // Close its queue first so a late response cannot trigger a delivery retry
  // against a listener that has already stopped.
  try {
    const { getWorld } = await import("workflow/runtime");
    const world = await getWorld();
    await world.close?.();
  } finally {
    await server.stop();
  }
}
