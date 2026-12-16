/** Provider-entered information is independent of a lab's printed facts. */
import { z } from "zod";
import type { labDocuments, labExtractions } from "../generated/schema";

// The SQL transaction creates both rows before the workflow can start.
export type ReportReservation = {
  document: typeof labDocuments.$inferSelect;
  run: typeof labExtractions.$inferSelect;
};
export const clientContext = z.object({
  birthDate: z.iso.date().or(z.literal("")).optional(),
  sex: z.string().max(80).optional(),
  notes: z.string().max(5000).optional(),
  fields: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(100),
        value: z.string().trim().max(1000),
      }),
    )
    .max(40)
    .default([]),
});
export const clientProfile = z.object({
  displayName: z.string().trim().max(120),
  context: clientContext,
});
export type ClientProfile = z.infer<typeof clientProfile>;
export const correction = z.object({
  extractionId: z.uuid(),
  observationId: z.string().min(1).max(256),
  value: z.string().trim().min(1).max(160),
  reason: z.string().trim().min(1).max(600),
});
export type Correction = z.infer<typeof correction>;
// Keep multipart overhead outside the PDF allowance. Use the same limit
// for the browser hint and the authoritative upload check on the server.
export const maxPdfBytes = 4_000_000;
export const newDocument = z.object({
  storage: z.enum(["local", "blob"]),
  filename: z.string().trim().min(1).max(255),
  sha256: z.hash("sha256"),
});
export type NewDocument = z.infer<typeof newDocument>;
