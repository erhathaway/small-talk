/**
 * Exercise individual workflow steps with temporary files and made-up
 * answers. This lets us check what happens when a saved answer is missing,
 * belongs to another page or comes from a different reader, without making a
 * paid request.
 *
 * We also simulate a retry by calling the same step twice. It should keep the
 * answer it already saved. That one answer can support a draft, but reading
 * it twice cannot turn it into two independent votes.
 */

import { test, expect, afterEach, beforeEach } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pdfJob, type PdfJob } from "../../types/pdf-workflow";
import { labReportConsensusSchema } from "../../types/extraction";
import { save, read, hash } from "./artifacts";
import { extractSlot, verifyPage, reviewImage } from "./steps";

let root: string;
let job: PdfJob;
const response = {
  slot: 1,
  page: 1,
  pages: [1],
  context: "layout",
  sha256: "a".repeat(64),
  model: "demo",
  responseId: "first",
  output: {
    results: [],
    notes: [],
    history: [],
    issues: [],
    specimen: null,
    dob: null,
    collected: null,
    reported: null,
  },
};
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "pdf-replay-"));
  job = pdfJob.parse({
    dir: join(root, "new"),
    documentId: "sample",
    file: "sample.pdf",
    sha256: response.sha256,
    models: ["demo"],
    visualModel: "image",
    source: { mode: "replay", dir: root },
  });
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

test("page concurrency defaults to four and requires a positive whole number", () => {
  expect(job.pageConcurrency).toBe(4);
  expect(pdfJob.parse({ ...job, pageConcurrency: 1 }).pageConcurrency).toBe(1);
  for (const pageConcurrency of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    expect(pdfJob.safeParse({ ...job, pageConcurrency }).success).toBe(false);
  }
});

test("offline slots reject missing and mismatched responses", async () => {
  await expect(extractSlot(job, 1, 1)).rejects.toThrow("Missing");
  for (const patch of [
    { page: 2, pages: [2] },
    { slot: 2 },
    { model: "other" },
    { sha256: "b".repeat(64) },
    { pages: [1, 2] },
  ]) {
    await save(join(root, "slots/1/1.json"), { ...response, ...patch });
    await expect(extractSlot(job, 1, 1)).rejects.toThrow("Invalid response");
  }
});

test("a saved slot survives a retry and cannot count as consensus", async () => {
  await save(join(root, "slots/1/1.json"), response);
  await extractSlot(job, 1, 1);
  await save(join(root, "slots/1/1.json"), {
    ...response,
    responseId: "later",
  });
  await extractSlot(job, 1, 1);
  await save(join(job.dir, "pages/1/index.json"), { fragments: [] });
  expect(await verifyPage(job, 1)).toBe(false);
  const page = await read(join(job.dir, "pages/1/candidate.json"));
  expect(page.votes).toEqual([]);
  expect(page.sources.map((s: { responseId: string }) => s.responseId)).toEqual(
    ["first"],
  );
  expect(labReportConsensusSchema.safeParse(page).success).toBe(false);
});

test("image replay requires the original pixels and the same targets", async () => {
  const targets = [{ name: "A", occurrence: 1, field: "unit" }];
  const image = new Uint8Array([1, 2, 3]);
  const dir = join(job.dir, "pages/1");
  await save(join(dir, "targets.json"), targets);
  await save(join(dir, "image.png"), image);
  for (const patch of [{ imageHash: "other" }, { targets: [] }]) {
    await save(join(root, "images/1.json"), {
      model: "image",
      page: 1,
      sha256: job.sha256,
      imageHash: hash(image),
      targets,
      ...patch,
    });
    await expect(reviewImage(job, 1)).rejects.toThrow("Image review mismatch");
  }
});
