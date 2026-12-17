// Load only the private page belonging to the cited extraction. Images
// travel to the main model as tool content and never into saved messages.
import { join } from "node:path";
import { loadImage, createCanvas } from "@napi-rs/canvas";
import { z } from "zod";
import type { AiInspection } from "../../../types/ai-labs";
import { workerDatabase } from "../../../db/connection";
import { aiSourceEvidence } from "../../../domain/ai-labs";
import {
  bytesAt,
  read,
  reportDirectory,
} from "../../extract-lab-results-from-pdf/artifacts";

export async function aiInspectPage(thread: string, input: AiInspection) {
  "use step";
  const result = await aiSourceEvidence(workerDatabase(), thread, input);
  if (
    !result ||
    input.page > result.pageCount ||
    result.sources.some((s) => s.page !== input.page)
  )
    return { error: "Source unavailable on this page." };
  const { run, sources } = result;
  const dir = join(
    reportDirectory(run.documentId, run.storage === "local"),
    run.id,
    "pages",
    String(input.page),
  );
  const image = await loadImage(await bytesAt(join(dir, "image.png")));
  const { width, height } = image;
  let approximate = false;
  let boxes = sources.flatMap((s) => (s.bounds ? [s.bounds] : []));
  if (input.view !== "page" && boxes.length !== sources.length) {
    // A text fragment may span several columns. Show at least the whole row.
    const index = z
      .object({
        geometry: z.object({
          width: z.number().positive(),
          height: z.number().positive(),
        }),
        fragments: z.array(
          z.object({
            id: z.string(),
            bounds: z
              .object({
                x: z.number(),
                y: z.number(),
                width: z.number(),
                height: z.number(),
              })
              .nullish(),
          }),
        ),
      })
      .safeParse(await read(join(dir, "index.json")).catch(() => null));
    if (index.success) {
      const { geometry, fragments } = index.data;
      for (const source of sources.filter((s) => !s.bounds)) {
        const box = fragments.find(
          (f) => f.id === input.page + "." + source.fragments?.[0]?.index,
        )?.bounds;
        if (
          box &&
          box.y >= 0 &&
          box.height > 0 &&
          box.y + box.height <= geometry.height
        )
          boxes.push({
            x: 0,
            width: 1,
            y: box.y / geometry.height,
            height: box.height / geometry.height,
          });
      }
    }
    approximate = true;
  }
  const view =
    boxes.length !== sources.length
      ? "page"
      : approximate && input.view === "field"
        ? "row"
        : input.view;
  // A row gets one text height of padding. A section includes nearby
  // headings and rows, about a sixth of the page above and below.
  const pad =
    view === "section" ? 1 / 6 : Math.max(...boxes.map((b) => b.height));
  const top =
    view === "page" ? 0 : Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
  const bottom =
    view === "page"
      ? 1
      : Math.min(1, Math.max(...boxes.map((b) => b.y + b.height)) + pad);
  const left =
    view === "field"
      ? Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad)
      : 0;
  const right =
    view === "field"
      ? Math.min(1, Math.max(...boxes.map((b) => b.x + b.width)) + pad)
      : 1;
  const canvas = createCanvas(
    Math.ceil(width * (right - left)),
    Math.ceil(height * (bottom - top)),
  );
  canvas
    .getContext("2d")
    .drawImage(image, -Math.floor(width * left), -Math.floor(height * top));
  return {
    view,
    approximate,
    page: input.page,
    extractionId: input.extractionId,
    image: canvas.toBuffer("image/png").toString("base64"),
  };
}
