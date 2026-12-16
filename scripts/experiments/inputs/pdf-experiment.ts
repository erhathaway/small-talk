/**
 * Keep the questions the same while changing how the AI answers them. For
 * example, it can copy “105” directly or give us the number of the text box
 * containing “105”. That lets us compare the two ways of reading a page.
 *
 * This file defines the answer formats shared by the paid comparison and its
 * offline scorer. A schema is a checklist for the shape of an answer. Both
 * formats ask for the same test details. Only the way a reader identifies
 * each piece of text changes.
 *
 * A list like [110] can be well formed even if piece 110 belongs to the wrong
 * test. The separate checks in score.ts look up the selected pieces and
 * compare them with the reviewed row.
 */

import { z } from "zod";

export const variantSchema = z.enum(["pdf", "fragments", "hybrid"]);
export type Variant = z.infer<typeof variantSchema>;

// A test name might span several pieces of text. The numbered format
// therefore allows an ordered list such as [108, 109]. The text format keeps
// the same name in one string.
function extraction<T extends z.ZodType>(field: T) {
  const optional = field.nullable();
  return z.object({
    observations: z.array(
      z.object({
        name: field,
        value: optional,
        flag: optional,
        unit: optional,
        range: optional,
        panel: optional,
        history: z.array(z.object({ value: field, date: optional })),
        comments: z.array(field),
      }),
    ),
    other: z.array(
      z.object({
        kind: z.enum([
          "patient",
          "provider",
          "specimen",
          "report",
          "panel",
          "chart",
          "comment",
          "interpretation",
          "unclassified",
          "decorative",
        ]),
        content: field,
      }),
    ),
    issues: z.array(
      z.object({
        reason: z.enum(["unreadable", "ambiguous", "partial", "unsupported"]),
        detail: z.string(),
        evidence: optional,
      }),
    ),
  });
}

export const transcribed = extraction(z.string().min(1));
export const referenced = extraction(z.array(z.number().int()).min(1));
export type Extraction =
  z.infer<typeof transcribed> | z.infer<typeof referenced>;
