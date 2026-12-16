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
  values: { slots, live, replay, images },
} = parseArgs({
  args,
  options: {
    slots: { type: "string", default: "1" },
    live: { type: "boolean" },
    replay: { type: "string" },
    images: { type: "string" },
  },
});
// A single timestamp can cover several PDFs. During an offline --all run,
// each sample must have its own answers under that same timestamp.
const selected = samples.filter((s) => s.id === id || id === "--all");
if (
  set !== "labcorp" ||
  !selected.length ||
  !["1", "3"].includes(slots) ||
  Boolean(live) === (replay !== undefined) ||
  (images !== undefined && (!replay || !runStamp.safeParse(images).success)) ||
  (replay !== undefined && !runStamp.safeParse(replay).success)
)
  throw Error(
    "Usage: fixtures:extract-lab-results-from-pdf labcorp <id|--all> [--slots 1|3] (--live | --replay <run> [--images <legacy-image-run>])",
  );
if (live && !process.env.AI_GATEWAY_API_KEY)
  throw Error("Set AI_GATEWAY_API_KEY in .env.local");

const root = join(import.meta.dir, "../..");
const runId = new Date().toISOString().replaceAll(":", "-");
const action = "extract-lab-results-from-pdf";
const bundle = join(root, ".well-known/workflow/v1");
// The package command runs “workflow build” first. It turns the marked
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
);
try {
  const { start } = await import("workflow/api");
  for (const sample of selected) {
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
      file: join(
        root,
        "fixtures",
        set,
        "reports",
        sample.id + "-" + sample.name + ".pdf",
      ),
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
      // Wait here for the final summary or a failure. That keeps the local
      // listener available while the SDK schedules steps, and makes --all
      // finish one PDF before it starts the next.
      const result = await run.returnValue;
      await save(file, { ...meta, status: "completed", result });
      console.log(sample.id, result);
    } catch (err) {
      await save(file, { ...meta, status: "failed" });
      throw err;
    }
  }
} finally {
  await server.stop(true);
}
