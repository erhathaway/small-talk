/**
 * Describe the finished results and check that each answer belongs to the
 * right report. A PDF may hold several reports. Each report can include
 * multiple collection dates, groups of tests called panels, and individual
 * results.
 *
 * Check the whole PDF together. Looking at a glucose result by itself cannot
 * tell us whether its citation points to another person’s report or to a page
 * that does not exist.
 */

import { z } from "zod";

// Reject empty strings without trimming the laboratory's original spelling.
const text = z.string().regex(/\S/);
const distinctStrings = z
  .array(text)
  .refine(
    (values) => new Set(values).size === values.length,
    "Duplicate entry",
  );
const fraction = z.number().min(0).max(1);
const bounds = z
  .strictObject({
    x: fraction,
    y: fraction,
    width: fraction.positive(),
    height: fraction.positive(),
  })
  .refine(
    (b) => b.x + b.width <= 1 && b.y + b.height <= 1,
    "Outside displayed page",
  );

// Save the highlight as a fraction of the page so it still lines up when
// someone zooms in. We can also point to a few characters within a longer
// piece of text.
export const resultSourceSchema = z
  .strictObject({
    id: text,
    page: z.int().positive(),
    verification: z.enum(["native_text", "reviewed_image", "unverified"]),
    // Cite the exact field substring even when the highlight spans an entire row.
    text: text.nullable(),
    row: text.optional(),
    bounds: bounds.optional(),
    fragments: z
      .array(
        z.strictObject({
          index: z.int().nonnegative(),
          // The index finds the piece of PDF text. A span narrows it to a
          // selection within that piece. For “575 (06/18/2024)”, start 0 and
          // end 3 select “575”. Omit the span to cite the entire piece.
          span: z
            .strictObject({
              start: z.int().nonnegative(),
              end: z.int().positive(),
            })
            .refine((s) => s.start < s.end, "Empty fragment span")
            .optional(),
        }),
      )
      .optional(),
  })
  .refine(
    (s) => s.verification === "unverified" || s.text !== null,
    "Verified sources need a reading",
  );
export type ResultSource = z.infer<typeof resultSourceSchema>;

// “Missing” means we could tell the lab left the space blank. “Extraction
// failed” means we could not tell what was there. Only “reported” gives us a
// value to show as a fact.
export const reportedFieldSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("reported"),
    value: text,
    sourceIds: distinctStrings.min(1),
  }),
  z.strictObject({ status: z.literal("missing") }),
  z.strictObject({ status: z.literal("not_applicable") }),
  z.strictObject({ status: z.literal("extraction_failed") }),
  z.strictObject({
    status: z.literal("unreadable"),
    sourceIds: distinctStrings,
  }),
  z.strictObject({
    status: z.literal("unverified"),
    sourceIds: distinctStrings.min(1),
  }),
  z.strictObject({
    status: z.literal("ambiguous"),
    candidates: distinctStrings.min(2),
    sourceIds: distinctStrings,
  }),
]);
export type ReportedField = z.infer<typeof reportedFieldSchema>;

const field = reportedFieldSchema;
const date = z
  .strictObject({ original: field, iso: z.iso.date().optional() })
  .refine(
    (d) => !d.iso || d.original.status === "reported",
    "Parsed date requires a reported date",
  );
const note = z.strictObject({
  kind: z.enum([
    "comment",
    "footnote",
    "method",
    "interpretation",
    "unclassified",
  ]),
  heading: field.optional(),
  text: field,
});
const notes = z.array(note).optional();
const details = z
  .array(z.strictObject({ label: field, value: field }))
  .optional();

// The same test can have a different reference range on a later report. Keep
// the range that was printed beside this particular result.
export const labResultSchema = z.strictObject({
  id: text,
  role: z.enum(["current", "historical", "recap"]),
  name: field,
  value: field,
  unit: field,
  referenceRange: field,
  flag: field,
  method: field.optional(),
  iconMeaning: field.optional(),
  chart: z
    .strictObject({
      scale: field,
      ticks: z.array(field),
      bands: z.array(z.strictObject({ label: field, interval: field })),
      highlightedInterval: field,
    })
    .refine((chart) => {
      const selected = chart.highlightedInterval;
      return (
        selected.status !== "reported" ||
        chart.bands.some(
          ({ interval }) =>
            interval.status === "reported" && interval.value === selected.value,
        )
      );
    }, "Highlighted interval must match a reported band")
    .optional(),
  notes,
  details,
});
export type LabResult = z.infer<typeof labResultSchema>;

// A panel is a group of tests the lab lists together, such as a metabolic
// panel. Each individual result in that group is called an observation.
export const labPanelSchema = z.strictObject({
  id: text,
  name: field,
  observations: z.array(labResultSchema),
  notes,
});
export const collectionSchema = z.strictObject({
  id: text,
  collected: date,
  specimenId: field,
  specimenType: field,
  fasting: field,
  panels: z.array(labPanelSchema),
  notes,
  details,
});
export type LabPanel = z.infer<typeof labPanelSchema>;
export type Collection = z.infer<typeof collectionSchema>;

// Check every citation against the list for this report. A nearby page in the
// same file might belong to someone else.
export const labReportSchema = z
  .strictObject({
    id: text,
    laboratory: field,
    accession: field,
    reported: date,
    patient: z.strictObject({
      name: field,
      dob: date,
      sex: field,
      identifier: field,
      details,
    }),
    orderingProvider: field,
    reportStatus: field,
    collections: z.array(collectionSchema),
    notes,
    details,
    sources: z.array(resultSourceSchema),
  })
  .superRefine((report, ctx) => {
    const sources = new Map(report.sources.map((s) => [s.id, s]));
    if (sources.size !== report.sources.length)
      ctx.addIssue({
        code: "custom",
        path: ["sources"],
        message: "Duplicate source ID",
      });

    // Fields occur at every level, including notes and chart labels. Walk the
    // parsed strict objects so new fields inherit the same citation checks.
    function check(value: unknown, path: (string | number)[]) {
      if (!value || typeof value !== "object") return;
      if (Array.isArray(value)) {
        value.forEach((v, i) => check(v, [...path, i]));
        return;
      }
      if ("status" in value) {
        const f = value as ReportedField;
        if (!("sourceIds" in f)) return;
        for (const [i, id] of f.sourceIds.entries()) {
          // Follow the link back to the printed words. A link from glucose
          // “70” to the range “70-99” would point to the right row but still
          // fail this check.
          const source = sources.get(id);
          if (
            !source ||
            (f.status === "reported" &&
              (source.verification === "unverified" || source.text !== f.value))
          ) {
            ctx.addIssue({
              code: "custom",
              path: [...path, "sourceIds", i],
              message: "Missing or unsupported report citation",
            });
          }
        }
        return;
      }
      for (const [key, v] of Object.entries(value)) check(v, [...path, key]);
    }
    check(report, []);
  });
export type LabReport = z.infer<typeof labReportSchema>;

// IDs and physical pages are scoped to this immutable extraction version.
// Nesting keeps historical observations with their own collection and range.
export const labDocumentSchema = z
  .strictObject({
    documentId: text,
    sha256: z.hash("sha256"),
    extractionVersion: z.int().positive(),
    pageCount: z.int().positive(),
    reports: z.array(labReportSchema),
  })
  .superRefine((doc, ctx) => {
    const seen = new Set<string>();
    for (const [i, report] of doc.reports.entries()) {
      const entities = [report, ...report.sources, ...report.collections];
      const ids = entities.map((e) => e.id);
      for (const collection of report.collections)
        for (const panel of collection.panels) {
          ids.push(panel.id, ...panel.observations.map((o) => o.id));
        }
      for (const id of ids) {
        if (seen.has(id))
          ctx.addIssue({
            code: "custom",
            path: ["reports", i],
            message: "Duplicate extraction ID " + id,
          });
        seen.add(id);
      }
      for (const [j, source] of report.sources.entries()) {
        if (source.page > doc.pageCount)
          ctx.addIssue({
            code: "custom",
            path: ["reports", i, "sources", j, "page"],
            message: "Page outside document",
          });
      }
    }
  });
export type LabDocument = z.infer<typeof labDocumentSchema>;
