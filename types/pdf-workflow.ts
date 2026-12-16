/**
 * Instructions for reading one PDF. A live run asks the AI for fresh answers
 * and can cost money. A replay reads saved answers from an earlier run. Both
 * write to a new folder so we can compare the results later.
 */

import { z } from "zod";

export const runStamp = z
  .string()
  .regex(/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/);
const model = z.string().min(1);
export const pdfJob = z.strictObject({
  documentId: z.string().min(1),
  extraction: z
    .object({ id: z.uuid(), version: z.int().positive() })
    .optional(),
  sha256: z.hash("sha256"),
  file: z.string().min(1),
  dir: z.string().min(1),
  // The workflow must advance by at least one whole page on every pass.
  streamProgress: z.boolean().optional(),
  pageConcurrency: z.int().positive().default(4),
  // One model entry means one draft reading per page. Three entries give us
  // three numbered slots to compare. They can name the same model. Two
  // entries are excluded because a split decision would have no majority.
  models: z.union([z.tuple([model]), z.tuple([model, model, model])]),
  visualModel: model,
  source: z.discriminatedUnion("mode", [
    z.strictObject({ mode: z.literal("live") }),
    z.strictObject({
      mode: z.literal("replay"),
      dir: z.string().min(1),
      images: z.string().min(1).optional(),
    }),
  ]),
});
export type PdfJob = z.infer<typeof pdfJob>;
