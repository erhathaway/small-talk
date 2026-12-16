/**
 * Does seeing the page before or after a result help the AI read it? This
 * paid experiment can vary the surrounding pages or ask for three readings of
 * the same page. Save the answers so we can check them offline.
 *
 *   bun run experiment:check-pdf-completeness labcorp 322000 layout 2
 *
 * This requests one paid reading of page 2 that includes chart details.
 * Replace layout with consensus for three independent readings. Omitting the
 * page numbers requests every page in the selected PDF.
 *
 * The timestamp identifies a folder under outputs/check-pdf-completeness/. A
 * single reading goes directly into a numbered page file. For consensus, the
 * answers go into slots/1/, slots/2/ and slots/3/. The offline scorer
 * combines them when you pass --consensus.
 */

import { join } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { samples } from "../../../fixtures/labcorp/samples";
import { inventoryPage } from "../../../workflow/extract-lab-results-from-pdf/extract-page";
import { extractWindow } from "../../../workflow/extract-lab-results-from-pdf/page";

const root = join(import.meta.dir, "../../..");
const [set, id, mode = "primary", ...numbers] = Bun.argv.slice(2);
const consensus = mode === "consensus";
// Consensus repeats the layout reading three times. Keeping the same
// questions for each slot lets us attribute disagreements to the separate
// readings.
const context = consensus ? "layout" : mode;
const selected = samples.filter((s) => id === "--all" || s.id === id);
const requested = new Set(numbers.map(Number));
if (
  set !== "labcorp" ||
  !selected.length ||
  !["layout", "primary", "overlap", "alone", "previous", "both"].includes(
    context,
  ) ||
  numbers.some((n) => !/^([1-9]\d*)$/.test(n)) ||
  (requested.size && id === "--all")
)
  throw Error(
    "Usage: experiment:check-pdf-completeness labcorp <id|--all> [consensus|layout|primary|overlap|alone|previous|both] [pages...]",
  );
if (!process.env.AI_GATEWAY_API_KEY)
  throw Error("Set AI_GATEWAY_API_KEY in .env.local");
const models = Array.from(
  { length: consensus ? 3 : 1 },
  (_, i) =>
    process.env["AI_MODEL_EXTRACTION_" + (i + 1)] || "openai/gpt-6-luna",
);
if (!consensus && !models[0].startsWith("openai/"))
  throw Error("Use an OpenAI model for the high-reasoning trial");
const runId = new Date().toISOString().replaceAll(":", "-");
console.log(runId, mode, models);
// Prepare page windows before starting workers. Keep the original physical
// page number alongside the copied input so the scorer can reopen the correct
// source.
const jobs: {
  sample: (typeof samples)[number];
  page: number;
  pages: number[];
  data: Uint8Array;
  neighbors?: string[];
}[] = [];
for (const sample of selected) {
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
    if ([...requested].some((n) => n > doc.numPages))
      throw Error(sample.id + " page outside document");
    for (let page = 1; page <= doc.numPages; page++) {
      if (requested.size && !requested.has(page)) continue;
      // “previous” and “both” add available neighbors as PDF pages. “overlap”
      // supplies the neighbors as text. In every case we only want results
      // from the requested page.
      const pages = [page];
      if (
        context !== "layout" &&
        context !== "alone" &&
        context !== "primary" &&
        page > 1
      )
        pages.unshift(page - 1);
      if ((context === "both" || context === "overlap") && page < doc.numPages)
        pages.push(page + 1);
      // Keep neighboring evidence outside the PDF so the primary page is unambiguous.
      // An empty list tells the reader to use the one-page instructions even
      // with no extra text. An undefined list means the PDF itself contains
      // the selected pages.
      const neighbors: string[] | undefined =
        context === "layout" || context === "primary" || context === "overlap"
          ? []
          : undefined;
      if (neighbors)
        for (const n of pages) {
          if (n === page) continue;
          const { items } = await (await doc.getPage(n)).getTextContent();
          neighbors.push(
            "Page " +
              n +
              ": " +
              items
                .flatMap((item) => ("str" in item ? [item.str] : []))
                .join(" "),
          );
        }
      jobs.push({
        sample,
        page,
        pages,
        neighbors,
        data: await extractWindow(doc, neighbors ? [page] : pages),
      });
    }
  } finally {
    await task.destroy();
  }
}

// Bound paid requests across the entire fixture set, including short reports.
async function worker() {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const { sample, page, pages, data } = job;
    await Promise.all(
      models.map(async (model, index) => {
        const slot = index + 1;
        const start = performance.now();
        try {
          const result = await inventoryPage(
            model,
            page,
            pages,
            data,
            job.neighbors,
            context === "layout",
          );
          const record = {
            model,
            slot,
            context,
            page,
            pages,
            sha256: sample.sha256,
            elapsedMs: performance.now() - start,
            ...result,
          };
          await Bun.write(
            join(
              root,
              "outputs/check-pdf-completeness/labcorp",
              sample.id,
              runId,
              ...(consensus ? ["slots", String(slot)] : []),
              page + ".json",
            ),
            JSON.stringify(record, null, 2),
          );
          console.log(
            sample.id,
            page,
            slot,
            result.output.results.length,
            "results",
            result.costUsd,
            "USD",
          );
        } catch (error) {
          console.error(
            sample.id,
            page,
            slot,
            error instanceof Error ? error.name : "failed",
          );
          process.exitCode = 1;
        }
      }),
    );
  }
}
// Each worker takes one page at a time. Three workers with three readers per
// page can make nine paid calls at once. The single-reader trials allow four
// pages at once. These limits apply only to this experiment.
await Promise.all(Array.from({ length: consensus ? 3 : 4 }, worker));
