/**
 * Tell the image reader which result to look at. If a test appears twice,
 * occurrence 1 means the first one from the top of the page. We ask for the
 * value as well as the disputed detail to help catch a wrong-row answer.
 */

import { z } from "zod";

export const visualTarget = z.object({
  name: z.string().min(1),
  occurrence: z.number().int().positive(),
  field: z.enum(["unit", "iconMeaning"]),
});
export type VisualTarget = z.infer<typeof visualTarget>;
export const visualReview = z.object({
  readings: z.array(
    visualTarget.extend({
      value: z.string().min(1).nullable(),
      reading: z.string().min(1).nullable(),
      uncertainty: z.string().min(1).nullable(),
    }),
  ),
});
export type VisualReview = z.infer<typeof visualReview>;
