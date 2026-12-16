/**
 * Check that copying pages out of a sample PDF keeps the same text and
 * appearance. The highlighted images help us see which words the code chose
 * for a result. This runs without asking the AI anything.
 *
 *   bun run fixtures:inspect-pdf-evidence labcorp 322000
 *
 * Open pages/001.png in the folder the command prints. Green boxes show text
 * matched to the reviewed cells. Blue outlines show other pieces of text we
 * could locate. A blue outline by itself says nothing about accuracy.
 *
 * The matching JSON file lists the text and its position. Open run.json for a
 * summary of the row checks and any differences found in the copied PDFs
 * under windows/.
 */

import { join } from "node:path";
import {
  getDocument,
  type PDFDocumentProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import { samples } from "../../fixtures/labcorp/samples";
import { references } from "../../fixtures/labcorp/references";
import {
  resolveEvidence,
  type Fields,
} from "../../workflow/extract-lab-results-from-pdf/evidence";
import {
  extractWindow,
  inspectPage,
} from "../../workflow/extract-lab-results-from-pdf/page";

const root = join(import.meta.dir, "../..");
const openPdf = (data: Uint8Array) =>
  getDocument({
    data: data.slice(),
    standardFontDataUrl: join(root, "node_modules/pdfjs-dist/standard_fonts/"),
  }).promise;

type PageSummary = Omit<
  Awaited<ReturnType<typeof inspectPage>>,
  "canvas" | "fragments"
> & {
  page: number;
  items: number;
  checks: { fields: Fields; ids: string[] | null }[];
};

// Reopen the copied PDF independently. A successful copy can still change a
// font or text position and invalidate a citation.
async function compareWindow(
  source: PDFDocumentProxy,
  pages: PageSummary[],
  primary: number,
  directory: string,
) {
  // A window is the page we are checking plus at most one neighbor on each
  // side. For page 3, the copy normally contains pages 2, 3 and 4. The first
  // and last pages have only one neighbor.
  const map = pages.filter((p) => Math.abs(p.page - primary) <= 1);
  const start = performance.now();
  const pdf = await extractWindow(
    source,
    map.map((p) => p.page),
  );
  const generationMs = performance.now() - start;
  await Bun.write(
    join(directory, "windows", String(primary).padStart(3, "0") + ".pdf"),
    pdf,
  );
  const copy = await openPdf(pdf);
  try {
    if (copy.numPages !== map.length)
      throw new Error(`Unexpected page count for window ${primary}`);
    const comparisons = [];
    for (const [i, originalPage] of map.entries()) {
      const result = await inspectPage(
        await copy.getPage(i + 1),
        originalPage.page,
      );
      comparisons.push({
        windowPage: i + 1,
        originalPage: originalPage.page,
        role: primary === originalPage.page ? "primary" : "context",
        geometry:
          JSON.stringify(result.geometry) ===
          JSON.stringify(originalPage.geometry),
        pixels: result.pixels === originalPage.pixels,
        text: result.textHash === originalPage.textHash,
      });
    }
    return { primary, bytes: pdf.length, generationMs, comparisons };
  } finally {
    await copy.loadingTask.destroy();
  }
}

async function inspect(sample: (typeof samples)[number]) {
  const filename = sample.id + "-" + sample.name + ".pdf";
  const bytes = await Bun.file(
    join(root, "fixtures/labcorp/reports", filename),
  ).bytes();
  if (Bun.SHA256.hash(bytes, "hex") !== sample.sha256)
    throw new Error("Fixture checksum mismatch");
  const directory = join(
    root,
    "outputs/inspect-pdf-evidence/labcorp",
    sample.id,
    new Date().toISOString().replaceAll(":", "-"),
  );
  console.log(directory);
  const original = await openPdf(bytes);
  const pages: PageSummary[] = [];
  const windows = [];
  const expected =
    references.find((r) => r.pdf === filename)?.observations ?? [];
  try {
    for (let n = 1; n <= original.numPages; n++) {
      const { canvas, fragments, ...summary } = await inspectPage(
        await original.getPage(n),
        n,
      );
      // Ask the row finder to locate the reviewed words without telling it
      // where they belong. Only accept a match if it finds the exact numbered
      // pieces we marked by hand.
      const checks = expected
        .filter((r) => r.page === n)
        .map((r) => {
          const fields: Fields = [
            r.name,
            r.value,
            "flag" in r ? (r.flag ?? null) : null,
            r.unit,
            r.referenceRange,
          ];
          const cells = resolveEvidence(fragments, fields)?.cells;
          const ids =
            cells && JSON.stringify(cells) === JSON.stringify(r.cells)
              ? cells.flatMap((cell) => cell?.map((id) => n + "." + id) ?? [])
              : null;
          if (!ids) console.error(sample.id, n, r.name, cells);
          return { fields, ids };
        });
      const selected = new Set(checks.flatMap((check) => check.ids ?? []));
      // The page reader has already recorded a fingerprint of the clean
      // picture. Draw boxes only on the inspection copy so the ink we add
      // here cannot change the comparison with the PDF.
      const ctx = canvas.getContext("2d");
      for (const { id, bounds } of fragments) {
        if (!bounds) continue;
        const { x, y, width, height } = bounds;
        ctx.strokeStyle = selected.has(id) ? "#007657" : "#3169ab55";
        if (selected.has(id)) {
          ctx.fillStyle = "#31cd8d44";
          ctx.fillRect(x, y, width, height);
        }
        ctx.strokeRect(x - 1, y - 1, width + 2, height + 2);
      }
      const path = join(directory, "pages", String(n).padStart(3, "0"));
      await Bun.write(path + ".png", canvas.toBuffer("image/png"));
      await Bun.write(
        path + ".json",
        JSON.stringify(
          { page: n, geometry: summary.geometry, fragments, checks },
          null,
          2,
        ),
      );
      pages.push({ page: n, ...summary, items: fragments.length, checks });
    }

    for (const { page: primary } of pages) {
      windows.push(await compareWindow(original, pages, primary, directory));
    }
  } finally {
    await original.loadingTask.destroy();
  }
  // A middle page can appear in three different windows. Count every copy
  // because a page could survive one combination of neighbors and change in
  // another.
  const comparisons = windows.flatMap((w) => w.comparisons);
  const failures = comparisons.filter(
    (c) => !c.geometry || !c.pixels || !c.text,
  );
  const matched = pages.flatMap((p) => p.checks).filter((c) => c.ids).length;
  await Bun.write(
    join(directory, "run.json"),
    JSON.stringify(
      { filename, sha256: sample.sha256, bytes: bytes.length, pages, windows },
      null,
      2,
    ),
  );
  console.log(
    sample.id,
    pages.length,
    "pages,",
    comparisons.length,
    "copied pages,",
    failures.length,
    "differences,",
    expected.length
      ? matched + "/" + expected.length + " reference rows matched"
      : "no reference rows",
  );
  if (failures.length || matched !== expected.length)
    throw new Error("Check run.json for differences");
}

const [set, id, ...extra] = Bun.argv.slice(2);
const selected = samples.filter((s) => id === "--all" || id === s.id);
if (set !== "labcorp" || !selected.length || extra.length) {
  console.error(
    "Usage: bun run fixtures:inspect-pdf-evidence labcorp <id|--all>",
  );
  process.exitCode = 1;
} else
  for (const sample of selected) {
    try {
      await inspect(sample);
    } catch (error) {
      console.error(sample.id, error);
      process.exitCode = 1;
    }
  }
