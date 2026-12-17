// The agent chooses report references inside a server-bound thread. Results
// keep their field sources so the browser can reopen the exact same version.
import { z } from "zod";
import { reportedFieldSchema as field, resultSourceSchema } from "./lab-report";

export const aiReportRef = z.strictObject({
  extractionId: z.uuid(),
  reportId: z.string().optional(),
});
export const aiObservationFilter = z.strictObject({
  biomarkers: z.array(z.string().trim().min(1)).optional(),
  extractionId: z.uuid().optional(),
  reportId: z.string().optional(),
  observationId: z.string().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
export const aiComparison = aiObservationFilter.extend({
  biomarkers: z.array(z.string().trim().min(1)).min(1),
});
export const aiReportPair = z.strictObject({
  first: aiReportRef,
  second: aiReportRef,
});
export const aiSourceRequest = z.strictObject({
  extractionId: z.uuid(),
  sourceIds: z.array(z.string()).min(1),
});
export const aiInspection = aiSourceRequest.extend({
  page: z.int().positive(),
  view: z.enum(["field", "row", "section", "page"]),
});
export type AiInspection = z.infer<typeof aiInspection>;
export type AiObservationFilter = z.infer<typeof aiObservationFilter>;

export const aiReading = z
  .object({
    extractionId: z.uuid(),
    reportId: z.string(),
    observationId: z.string(),
    role: z.enum(["current", "historical", "recap"]),
    panel: field,
    laboratory: field,
    specimen: field,
    method: field.optional(),
    collected: field,
    date: z.iso.date().optional(),
    name: field,
    value: field,
    unit: field,
    referenceRange: field,
    flag: field,
    correction: z.string().optional(),
    collectionId: z.string().optional(),
    sources: z.array(resultSourceSchema),
  })
  .superRefine((reading, ctx) => {
    // Recheck the saved projection as well as the full extraction. A page
    // containing the same digits in another column cannot support a value.
    const sources = new Map(
      reading.sources.map((source) => [source.id, source]),
    );
    for (const key of [
      "name",
      "value",
      "unit",
      "referenceRange",
      "flag",
      "collected",
      "laboratory",
      "specimen",
      "method",
      "panel",
    ] as const) {
      const value = reading[key];
      if (value?.status !== "reported") continue;
      for (const id of value.sourceIds) {
        const source = sources.get(id);
        if (
          !source ||
          source.verification === "unverified" ||
          source.text !== value.value
        )
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: "Unsupported reported field",
          });
      }
    }
  });
export type AiReading = z.infer<typeof aiReading>;
export const aiChange = z.object({
  name: z.string(),
  comparable: z.boolean(),
  reason: z.string().optional(),
  absoluteChange: z.number().optional(),
  percentageChange: z.number().optional(),
  unit: z.string().optional(),
  direction: z.enum(["increasing", "decreasing", "unchanged"]).optional(),
  normalized: z.boolean().optional(),
});
export type AiChange = z.infer<typeof aiChange>;
export const aiEvidence = z.object({
  readings: z.array(aiReading),
  changes: z.array(aiChange),
  inspections: z
    .array(
      z.object({
        extractionId: z.uuid(),
        page: z.int().positive(),
        view: aiInspection.shape.view,
        approximate: z.boolean(),
      }),
    )
    .optional(),
});
export type AiEvidence = z.infer<typeof aiEvidence>;
export const aiEvidencePart = z.object({
  type: z.literal("data-aiLabs"),
  data: aiEvidence,
});
export const aiTextPart = z.object({
  type: z.literal("text"),
  text: z.string(),
  extractionId: z.uuid().optional(),
});
