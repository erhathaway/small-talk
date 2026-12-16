/**
 * Define what we ask the AI to copy from a page. Keep “<0.01” and “0.90”
 * exactly as printed. Converting them to numbers would lose the less-than
 * sign or the final zero.
 *
 * A blank answer means the reader supplied nothing. We still need to check
 * whether the lab left that space blank or the reader missed it.
 */

import { z } from "zod";

const text = z.string().min(1);
export const pageCoverage = z.object({
  specimen: text.nullable(),
  dob: text.nullable(),
  collected: text.nullable(),
  reported: text.nullable(),
  results: z.array(
    z.object({
      name: text,
      value: text,
      unit: text.nullable(),
      range: text.nullable(),
      flag: text.nullable(),
      panel: text.nullable(),
    }),
  ),
  history: z.array(
    z.object({ name: text, value: text, date: text.nullable() }),
  ),
  notes: z.array(z.object({ heading: text.nullable(), text })),
  issues: z.array(text),
});
export type PageCoverage = z.infer<typeof pageCoverage>;

export const layoutCoverage = pageCoverage.extend({
  results: z.array(
    pageCoverage.shape.results.element.extend({
      scale: text.nullable(),
      bands: z.array(
        z.object({
          label: text,
          interval: text,
          highlighted: z.boolean().nullable(),
        }),
      ),
      iconMeaning: text.nullable(),
    }),
  ),
});
export type LayoutCoverage = z.infer<typeof layoutCoverage>;
