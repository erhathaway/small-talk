/** Public identifiers and progress for the developer fixture runner. A file
 * path, API key or provider response never belongs in an activity event. */
import { z } from "zod";

export const runId = z.uuid();
export const extractionRun = z.object({
  id: runId,
  launchId: z.string().min(1),
  created: z.iso.datetime(),
  name: z.string(),
  fixture: z.string().optional(),
  sha256: z.hash("sha256"),
  models: z.array(z.string()),
  visualModel: z.string(),
  pageConcurrency: z.int().positive(),
  concurrency: z.int().positive(),
  createdBy: z.uuid(),
});
export type ExtractionRun = z.infer<typeof extractionRun>;

export const progress = z.object({
  stage: z.enum([
    "indexing",
    "indexed",
    "reading",
    "retrying",
    "read-failed",
    "read",
    "checked",
    "reviewing",
    "reviewed",
    "review-failed",
    "assembling",
    "saved",
  ]),
  page: z.int().positive().optional(),
  pages: z.int().positive().optional(),
  slot: z.int().positive().optional(),
  attempt: z.int().positive().optional(),
  maxAttempts: z.int().positive().optional(),
  retryAt: z.int().positive().optional(),
  reason: z
    .enum([
      "Gateway authentication failed",
      "Request rejected",
      "Rate limited",
      "Request timed out",
      "Invalid model output",
      "Gateway unavailable",
      "Network interruption",
      "Model request failed",
      "Provider cooldown exceeds five minutes",
    ])
    .optional(),
  elapsedMs: z.number().optional(),
  tokens: z.number().optional(),
  cost: z.number().optional(),
});
export type Progress = z.infer<typeof progress>;

// Only expose files the inspector actually links to. In particular, a
// selected page or reader must not be able to escape its run directory.
export const artifactName = z
  .string()
  .regex(
    /^(original\.pdf|(?:document|draft|review)\.json|pages\/[1-9]\d*\/(?:(?:candidate|review|index|targets)\.json|image\.png)|slots\/[123]\/[1-9]\d*\.json|images\/[1-9]\d*\.json)$/,
  );
export const execution = z.object({
  id: z.string().min(1),
  started: z.int().positive(),
});
const usage = z.object({
  tokens: z.int().nonnegative().nullable(),
  cost: z.number().nonnegative().nullable(),
});
export type Usage = z.infer<typeof usage>;
export const completion = z.object({
  finished: z.int().positive(),
  pages: z.int().positive(),
  reports: z.int().nonnegative(),
  usage: z
    .object({ total: usage, reports: z.record(z.string(), usage) })
    .optional(),
});

// Keep only the review fields that are used in the overview. Reader
// responses and full text are available separately in the raw output.
const page = z.int().positive();
export const reviewSummary = z.object({
  groups: z.array(
    z.object({
      issues: z.array(z.object({ page, message: z.string() })),
      reportId: z.string().optional(),
      unmatchedNotes: z.array(
        z.object({
          page,
          variants: z
            .array(
              z.object({
                heading: z.string().nullish(),
                text: z.string(),
              }),
            )
            .optional(),
        }),
      ),
    }),
  ),
  unassigned: z.array(z.object({ pages: z.array(page), reason: z.string() })),
  visual: z.array(
    z.object({
      page,
      error: z.string().optional(),
      readings: z
        .array(
          z.object({
            status: z.string(),
            prior: z.string().nullish(),
            visual: z.object({ reading: z.string().nullish() }).nullish(),
            target: z.object({
              name: z.string(),
              field: z.string().optional(),
              occurrence: z.int().positive().optional(),
            }),
          }),
        )
        .optional(),
    }),
  ),
});

// Keep one update per SDK event for reconnection. Strip diagnostics and
// collapse unsuccessful attempts into neutral activity until the run ends.
export const providerProgress = progress
  .pick({ stage: true, page: true, pages: true, slot: true })
  .transform((event) => ({
    ...event,
    stage:
      event.stage === "read-failed"
        ? ("reading" as const)
        : event.stage === "review-failed"
          ? ("reviewed" as const)
          : event.stage,
  }));
export type ProviderProgress = z.infer<typeof providerProgress>;
