/**
 * We need two views of a page. The text tells us exactly what was printed and
 * where. A picture shows things the text leaves out, like the box around a
 * highlighted range. Both views use the page number in the original PDF.
 *
 * A PDF can look like a tidy spreadsheet while storing “Glucose”, “70” and
 * “mg/dL” as separate pieces of text. We call each piece a fragment. We keep
 * its position so evidence.ts can work out which pieces line up under the
 * same heading or across the same row.
 *
 * There are also two ways to count pages. A lab may print “Page 1” again at
 * the start of a second report. If that sheet is fourth in the file, its
 * citations still say page 4. Even when we send just that sheet to the AI, we
 * keep its original place in the file.
 */

import { hash } from "./artifacts";
import { createRequire } from "node:module";
import type {
  PDFDocumentProxy,
  PDFPageProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs";

// Load native bindings and the PDF.js worker from their installed packages.
// The standalone workflow bundler cannot inline platform-specific binaries.
const load = createRequire(import.meta.url);
export const { createCanvas, loadImage } = load(
  "@napi-rs/canvas",
) as typeof import("@napi-rs/canvas");
// Loading the worker registers its message handler with PDF.js in Node.
// The literal package path also lets Vercel include this file in the
// function. PDF.js normally finds it through a computed dynamic import.
load("pdfjs-dist/legacy/build/pdf.worker.mjs");
export const { getDocument, Util } = load(
  "pdfjs-dist/legacy/build/pdf.mjs",
) as typeof import("pdfjs-dist/legacy/build/pdf.mjs");

export async function extractWindow(source: PDFDocumentProxy, pages: number[]) {
  // PDF.js uses null for the open document and zero-based indices for extraction.
  const includePages = pages.map((page) => page - 1);
  const pdf = await source.extractPages([{ document: null, includePages }]);
  if (!pdf?.length)
    throw new Error(`Could not extract pages ${pages.join(", ")}`);
  return pdf;
}

// We use the original positions to match rows and the on-screen positions to
// highlight them. Keep the original numbering when skipping blank text so
// earlier citations still point to the right words.
export async function inspectPage(page: PDFPageProxy, originalPage: number) {
  const start = performance.now();
  // Draw the page at 150% of its base size. A gap of 10 page units becomes 15
  // pixels in the image. Text matching uses the original units. The outline
  // check in chart.ts counts pixels, so check its distances again if this
  // scale changes.
  const scale = 1.5;
  const viewport = page.getViewport({ scale });
  const { width, height, rotation } = viewport;
  const { items, styles } = await page.getTextContent();
  const fragments = items.flatMap((item, index) => {
    if (!("str" in item) || !item.str.trim()) return [];
    const { str, transform, fontName } = item;
    const [a, b, c, d, x, y] = Util.transform(viewport.transform, transform);
    const { ascent, descent, vertical } = styles[fontName]!;
    // Some fonts give us no usable letter height. Mark the box as an estimate
    // so we do not show a misleading highlight.
    const estimated = !(ascent > 0 && descent <= 0);
    const top = estimated ? 0.75 : ascent;
    const bottom = estimated ? -0.2 : descent;
    // Rotated text is still useful to read, but the box calculation below
    // only works for horizontal text.
    const bounds =
      !vertical && a > 0 && d < 0 && !b && !c
        ? {
            x,
            y: y + top * d,
            width: item.width * scale,
            height: (bottom - top) * d,
            estimated,
          }
        : null;
    return [
      {
        // In sample 322000, “1.110” means page 1, text piece 110. This is the
        // address of the glucose result. The number printed there is 70.
        id: originalPage + "." + index,
        text: str,
        transform,
        width: item.width,
        height: item.height,
        bounds,
      },
    ];
  });
  const indexed = performance.now();
  const canvas = createCanvas(Math.ceil(width), Math.ceil(height));
  await page.render({
    canvas: canvas as unknown as HTMLCanvasElement,
    viewport,
  }).promise;
  const rendered = performance.now();
  return {
    canvas,
    fragments,
    textHash: hash(JSON.stringify(fragments)),
    geometry: { width, height, rotation, scale },
    pixels: hash(canvas.data()),
    indexMs: indexed - start,
    renderMs: rendered - indexed,
  };
}
