/**
 * Ask the AI to take a fresh look at details that were hard to read. Put all
 * questions about one page in a single paid request. We can repeat a fixed
 * list of questions or use the problems found in a previous run.
 *
 *   bun run experiment:review-pdf-images labcorp 322000
 *
 * This uses the fixed set of questions. Append the timestamp of a fully
 * scored layout run to choose questions from its coverage.json instead. A
 * page with no questions costs nothing.
 *
 * Each selected page gets a PNG and a matching JSON answer under
 * outputs/review-pdf-images/. Keep the printed image run ID and the original
 * layout run ID together for experiment:score-pdf-images.
 */

import { reviewPages } from "./review-pages";
import { join } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { samples } from "../../../fixtures/labcorp/samples";
import { reviewPdfImage } from "../../../workflow/extract-lab-results-from-pdf/review-pdf-image";
import { inspectPage } from "../../../workflow/extract-lab-results-from-pdf/page";
import { trial } from "../../../fixtures/labcorp/visual-targets";
const [set, id, baseline, ...extra] = Bun.argv.slice(2);
const selected = samples.filter(
  (s) => (baseline || trial[s.id]) && (id === "--all" || id === s.id),
);
if (set !== "labcorp" || !selected.length || extra.length)
  throw Error(
    "Usage: experiment:review-pdf-images labcorp <id|--all> [layout-run]",
  );
if (!process.env.AI_GATEWAY_API_KEY)
  throw Error("Set AI_GATEWAY_API_KEY in .env.local");
const root = join(import.meta.dir, "../../..");
const model = process.env.AI_MODEL_VISUAL_REVIEW || "openai/gpt-6.3-astra";
const runId = new Date().toISOString().replaceAll(":", "-");
console.log(runId, model);
const jobs = [];
for (const sample of selected) {
  const pages = await reviewPages(sample, baseline);
  if (!Object.keys(pages).length) continue;
  const data = await Bun.file(
    join(
      root,
      "fixtures/labcorp/reports",
      sample.id + "-" + sample.name + ".pdf",
    ),
  ).bytes();
  if (Bun.SHA256.hash(data, "hex") !== sample.sha256)
    throw Error(sample.id + " checksum mismatch");
  const task = getDocument({
    data,
    standardFontDataUrl: join(root, "node_modules/pdfjs-dist/standard_fonts/"),
  });
  try {
    const doc = await task.promise;
    for (const [number, targets] of Object.entries(pages)) {
      const page = Number(number);
      const { canvas } = await inspectPage(await doc.getPage(page), page);
      // Use a clean picture so boxes drawn by the inspection script cannot
      // suggest an answer. Saving the same picture we send lets the scorer
      // verify it later.
      const image = canvas.toBuffer("image/png");
      const path = join(
        root,
        "outputs/review-pdf-images/labcorp",
        sample.id,
        runId,
        number,
      );
      await Bun.write(path + ".png", image);
      jobs.push({ sample, page, targets, image, path });
    }
  } finally {
    await task.destroy();
  }
}
console.log(jobs.length, "pages selected for image review");
// Send the selected pages together. Several questions about one chart still
// cost one request for that page. A failure on one page leaves the other
// saved answers available for inspection.
await Promise.all(
  jobs.map(async ({ sample, page, targets, image, path }) => {
    const start = performance.now();
    try {
      const result = await reviewPdfImage(model, image, targets);
      const elapsedMs = Math.round(performance.now() - start);
      await Bun.write(
        path + ".json",
        JSON.stringify(
          {
            model,
            baseline,
            page,
            sha256: sample.sha256,
            imageHash: Bun.SHA256.hash(image, "hex"),
            targets,
            elapsedMs,
            ...result,
          },
          null,
          2,
        ),
      );
      console.log(sample.id, page, elapsedMs, "ms", result.costUsd, "USD");
    } catch (error) {
      console.error(
        sample.id,
        page,
        error instanceof Error ? error.name : "failed",
      );
      process.exitCode = 1;
    }
  }),
);
