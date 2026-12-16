/**
 * Try different ways of showing the AI the same page. We can send a PDF,
 * numbered pieces of text, or a picture with the numbered text. Each attempt
 * costs money. Save the answers and timings so we can compare them later.
 *
 *   bun run experiment:compare-pdf-inputs labcorp 322000 2
 *
 * This tries all three formats on page 2. Append pdf, fragments or hybrid to
 * pay for only that format. The other options test repeated readings,
 * reasoning effort or which neighboring pages the reader sees.
 *
 * Save the timestamp printed under outputs/compare-pdf-inputs/. Pass it to
 * experiment:score-pdf-inputs to check the answers against the reviewed rows
 * without paying for another reading.
 */

import { join } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { samples } from "../../../fixtures/labcorp/samples";
import {
  extractWindow,
  inspectPage,
} from "../../../workflow/extract-lab-results-from-pdf/page";
import { compareInput } from "./request-input-comparison";
import { variantSchema, type Variant } from "./pdf-experiment";
import type { UserContent } from "ai";

const root = join(import.meta.dir, "../../..");
const [set, id, number, choice, ...extra] = Bun.argv.slice(2);
const sample = samples.find((s) => s.id === id);
const page = Number(number);
if (
  set !== "labcorp" ||
  !sample ||
  !Number.isSafeInteger(page) ||
  page < 1 ||
  extra.length
)
  throw Error(
    "Usage: experiment:compare-pdf-inputs labcorp <id> <page> [pdf|fragments|hybrid|hybrid-repeat|pdf-repeat|effort|context]",
  );
if (!process.env.AI_GATEWAY_API_KEY)
  throw Error("Set AI_GATEWAY_API_KEY in .env.local");
const model = process.env.AI_MODEL_EXTRACTION_1 || "openai/gpt-6-luna";
const directory = join(
  root,
  "outputs/compare-pdf-inputs/labcorp",
  sample.id,
  new Date().toISOString().replaceAll(":", "-"),
);
console.log(directory);

// Prepare a variant from the checked fixture bytes. Keep the primary text
// index stable across repeats so a fragment ID has the same meaning in every
// answer.
async function run(
  variant: Variant,
  fixture: (typeof samples)[number],
  reasoning: "low" | "medium" | "high" = "high",
  context: "alone" | "next" | "both" = "alone",
) {
  const start = performance.now();
  const bytes = await Bun.file(
    join(
      root,
      "fixtures/labcorp/reports",
      fixture.id + "-" + fixture.name + ".pdf",
    ),
  ).bytes();
  if (Bun.SHA256.hash(bytes, "hex") !== fixture.sha256)
    throw Error("Fixture checksum mismatch");
  const task = getDocument({
    data: bytes,
    standardFontDataUrl: join(root, "node_modules/pdfjs-dist/standard_fonts/"),
  });
  try {
    const doc = await task.promise;
    if (page > doc.numPages) throw Error("Page outside document");
    // When we add a neighbor, the requested page can move within the copy.
    // Keep the original page numbers in order so the model knows which one to
    // read and the scorer can reopen it.
    const pages =
      context === "alone"
        ? [page]
        : (context === "next"
            ? [page, page + 1]
            : [page - 1, page, page + 1]
          ).filter((n) => n > 0 && n <= doc.numPages);
    if (
      (context === "next" && pages.length === 1) ||
      (context === "both" && page === 1)
    )
      return;
    const input: UserContent = [];
    if (variant === "pdf") {
      input.push({
        type: "file",
        data: await extractWindow(doc, pages),
        mediaType: "application/pdf",
        filename: "page.pdf",
      });
    }
    const index = await inspectPage(await doc.getPage(page), page);
    if (variant !== "pdf") {
      // Each piece of text travels with its number and its position measured
      // from the top left. Round positions to whole pixels to keep the
      // message short. The scorer still looks up the original text by number.
      const items = index.fragments.map((f) => [
        Number(f.id.split(".")[1]),
        Math.round(f.bounds?.x ?? f.transform[4] * index.geometry.scale),
        Math.round(
          f.bounds?.y ??
            index.geometry.height - f.transform[5] * index.geometry.scale,
        ),
        f.text,
      ]);
      input.push({ type: "text", text: JSON.stringify(items) });
      if (variant === "hybrid")
        input.push({
          type: "file",
          data: index.canvas.toBuffer("image/png"),
          mediaType: "image/png",
        });
    }
    // Repeat the trial on a single immutable index with independent calls.
    const slots = choice?.endsWith("-repeat") ? [1, 2, 3] : [1];
    await Promise.all(
      slots.map(async (slot) => {
        const selected = process.env["AI_MODEL_EXTRACTION_" + slot] || model;
        if (!selected.startsWith("openai/"))
          throw Error(
            "This trial requires an OpenAI model with high reasoning",
          );
        const ready = performance.now();
        const result = await compareInput(
          selected,
          variant,
          page,
          input,
          reasoning,
          pages,
        );
        const end = performance.now();
        const run = {
          variant,
          model: selected,
          slot,
          page,
          sha256: fixture.sha256,
          textHash: index.textHash,
          reasoning,
          pages,
          context,
          preparationMs: ready - start,
          modelMs: end - ready,
          totalMs: end - start,
          ...result,
        };
        await Bun.write(
          join(
            directory,
            slots.length > 1
              ? variant + "-" + slot + ".json"
              : choice === "effort"
                ? reasoning + ".json"
                : choice === "context"
                  ? context + ".json"
                  : variant + ".json",
          ),
          JSON.stringify(run, null, 2),
        );
        console.log(
          id,
          page,
          variant,
          reasoning,
          context,
          slot,
          result.output.observations.length,
          "observations",
          result.usage.totalTokens,
          "tokens",
          run.totalMs.toFixed(),
          "ms",
          result.costUsd,
          "USD",
        );
      }),
    );
  } finally {
    await task.destroy();
  }
}

// The default compares three formats. A repeat holds the format fixed and
// asks three times. The effort and context options change one setting at a
// time while keeping PDF input.
const variants =
  choice === "hybrid-repeat"
    ? ["hybrid" as const]
    : choice === "pdf-repeat" || choice === "effort" || choice === "context"
      ? ["pdf" as const]
      : choice
        ? [variantSchema.parse(choice)]
        : variantSchema.options;
try {
  if (choice === "effort")
    await Promise.all(
      (["low", "medium", "high"] as const).map((level) =>
        run("pdf", sample, level),
      ),
    );
  else if (choice === "context")
    await Promise.all(
      (["alone", "next", "both"] as const).map((mode) =>
        run("pdf", sample, "high", mode),
      ),
    );
  else await Promise.all(variants.map((variant) => run(variant, sample)));
} catch (error) {
  const e = error as { name: string; statusCode?: number; message: string };
  console.error(
    id,
    page,
    choice,
    e.name,
    e.statusCode ?? "",
    e.message
      .replaceAll(process.env.AI_GATEWAY_API_KEY, "[redacted]")
      .slice(0, 240),
  );
  process.exitCode = 1;
}
