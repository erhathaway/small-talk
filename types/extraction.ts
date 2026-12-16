/**
 * A slot is a numbered place for one reader’s answer on one page. The model
 * name says which AI we asked. The response ID says which reply we got.
 * If slot 2 needs another attempt, its number stays 2. A fresh reply gets
 * its own ID, so we can tell when two slots reuse the very same reply.
 */

import { z } from "zod";
import { layoutCoverage } from "./pdf-page-extraction";

const slot = z.int().min(1).max(3);
const page = z.int().positive();
const response = z.object({
  model: z.string().min(1),
  slot,
  responseId: z.string().min(1),
  costUsd: z.union([z.string(), z.number()]).nullable().optional(),
  elapsedMs: z.number().nonnegative().optional(),
});
const origin = { sha256: z.hash("sha256"), context: z.literal("layout"), page };

// Transport details such as token counts stay in the raw response file.
export const labReportExtractionSchema = response
  .extend({
    ...origin,
    pages: z.array(page).min(1),
    output: layoutCoverage,
  })
  .refine(
    (r) => r.pages.includes(r.page) && new Set(r.pages).size === r.pages.length,
    "Invalid page window",
  );
export type LabReportExtraction = z.infer<typeof labReportExtractionSchema>;

const slots = z
  .array(slot)
  .refine((a) => new Set(a).size === a.length, "Duplicate slot");
const voteValue = z.union([
  z.string(),
  z.boolean(),
  z.null(),
  layoutCoverage.shape.results.element.shape.bands,
]);
// Count the three answers again when loading a saved result. This catches
// cases where the list of readers marked as agreeing differs from what they
// actually said.
const fieldVote = z
  .strictObject({
    row: z.string().min(1),
    field: z.enum([
      "specimen",
      "dob",
      "collected",
      "reported",
      "present",
      ...layoutCoverage.shape.results.element.keyof().options,
    ]),
    values: z.array(voteValue).length(3),
    // If slots 1 and 3 say “70” and slot 2 skips the row, supporters is [1,
    // 3] and abstained is [2]. If slot 2 says “76”, it disagreed but did
    // vote, so abstained is empty.
    supporters: slots,
    abstained: slots,
  })
  .refine((v) => {
    // Both a skipped row and a blank unit get saved as null. The abstained
    // list tells us which readers skipped the row so we can leave them out of
    // the count.
    if (v.abstained.some((s) => v.values[s - 1] !== null)) return false;
    const votes = v.values.map((value, i) =>
      v.abstained.includes(i + 1) ? undefined : JSON.stringify(value),
    );
    const majority = votes.flatMap((value, i) =>
      value !== undefined && votes.filter((x) => x === value).length >= 2
        ? [i + 1]
        : [],
    );
    return (
      majority.length === v.supporters.length &&
      majority.every((s) => v.supporters.includes(s))
    );
  }, "Supporters disagree with the recorded votes");

// Even three matching answers can be wrong. Check the page before treating
// any of these answers as a fact from the report.
export const labReportConsensusSchema = z.object({
  ...origin,
  sources: z
    .array(response)
    .length(3)
    .refine(
      (a) =>
        a.every((s, i) => s.slot === i + 1) &&
        new Set(a.map((s) => s.responseId)).size === 3,
      "Expected distinct responses in slot order",
    ),
  output: layoutCoverage,
  votes: z.array(fieldVote),
  history: z.array(
    z.strictObject({
      item: layoutCoverage.shape.history.element,
      slots: slots.min(1),
    }),
  ),
  notes: z.array(
    z.strictObject({
      item: layoutCoverage.shape.notes.element,
      slots: slots.min(1),
    }),
  ),
});
export type LabReportConsensus = z.infer<typeof labReportConsensusSchema>;

// A draft can be inspected with the same evidence tools, but has no votes.
export const draftPageSchema = labReportConsensusSchema.extend({
  sources: z.array(response.extend({ slot: z.literal(1) })).length(1),
  votes: z.array(fieldVote).length(0),
});
