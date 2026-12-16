/** Developer display checks use made-up rows and never start a workflow. */
import { expect, test } from "bun:test";
import {
  artifactName,
  progress,
  runId,
} from "../../../../types/extraction-run";
import { displayField, summarizeReview } from "./extraction-results";

test("the file endpoint accepts run artifacts without accepting storage paths", () => {
  for (const name of [
    "original.pdf",
    "document.json",
    "pages/2/index.json",
    "slots/3/12.json",
    "images/5.json",
  ])
    expect(artifactName.safeParse(name).success).toBe(true);
  for (const name of [
    "../original.pdf",
    "pages/../document.json",
    "slots/4/1.json",
    "execution.json",
    "/original.pdf",
    "pages/0/index.json",
  ])
    expect(artifactName.safeParse(name).success).toBe(false);
  expect(runId.safeParse("../index").success).toBe(false);
});

test("a printed comparator and trailing zeroes survive the results table", () => {
  expect(
    displayField({ status: "reported", value: "<0.010", sourceIds: ["r1"] }),
  ).toBe("<0.010");
  expect(displayField({ status: "unverified", sourceIds: ["r2"] })).toBe(
    "unverified",
  );
  expect(displayField({ status: "missing" })).not.toBe(
    displayField({ status: "extraction_failed" }),
  );
});

test("the issue summary keeps unassigned pages and failed image review visible", () => {
  const review = summarizeReview({
    groups: [{ issues: [], unmatchedNotes: [{ page: 1 }] }],
    unassigned: [{ pages: [2], reason: "No specimen ID" }],
    visual: [{ page: 2, error: "Image review failed" }],
  });
  expect(review.issues.join(" ")).toContain("Unassigned page 2");
  expect(review.issues.join(" ")).not.toContain("disagreed");
  expect(review.imagePages).toEqual([2]);
  expect(review.imageResponses).toEqual([]);
});

test("progress contains counters and timings without the reader output", () => {
  const event = { stage: "read", page: 2, slot: 1, elapsedMs: 15 } as const;
  expect(
    progress.parse({ ...event, output: { text: "synthetic note" } }),
  ).toEqual(event);
});
