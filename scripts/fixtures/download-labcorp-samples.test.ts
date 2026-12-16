/**
 * Check the downloader without contacting Labcorp. Each test gets an empty
 * temporary folder and supplies its own pretend download. The tiny example
 * only needs the PDF file signature and a known fingerprint because these
 * checks happen before anyone tries to read a page.
 *
 * A failed download should leave no new report behind. An unexpected file
 * already on disk should survive the check exactly as we found it.
 */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { downloadSample } from "./download-labcorp-samples";

const pdf = "%PDF-1.7\nexample\n%%EOF";
const sample = {
  id: "001453",
  name: "example",
  sha256: createHash("sha256").update(pdf).digest("hex"),
};
let directory: string;
let path: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "labcorp-test-"));
  path = join(directory, "001453-example.pdf");
});

afterEach(async () => {
  await rm(directory, { recursive: true });
});

test("preserves leading zeroes and verifies existing files offline", async () => {
  let calls = 0;
  // Count requests across both runs. The second run should verify the local
  // copy without asking for the file again.
  const request = async (url: string) => {
    calls++;
    expect(url).toBe(
      "https://files.labcorp.com/testmenu-d8/sample_reports/001453.pdf",
    );
    return new Response(pdf);
  };

  expect(await downloadSample(sample, directory, request)).toBe("downloaded");
  expect(await Bun.file(path).text()).toBe(pdf);
  expect(await downloadSample(sample, directory, request)).toBe("verified");
  expect(calls).toBe(1);
});

test("leaves a mismatched local file untouched", async () => {
  await Bun.write(path, "%PDF-local");
  await expect(
    downloadSample(sample, directory, async () => new Response(pdf)),
  ).rejects.toThrow("SHA-256");
  expect(await Bun.file(path).text()).toBe("%PDF-local");
});

test("rejects unsuccessful, non-PDF, and changed downloads before writing", async () => {
  for (const [response, message] of [
    [new Response(null, { status: 404 }), "HTTP 404"],
    [new Response("<html>"), "Expected a PDF"],
    [new Response("%PDF-changed"), "SHA-256"],
  ] as const) {
    await expect(
      downloadSample(sample, directory, async () => response),
    ).rejects.toThrow(message);
    expect(await Bun.file(path).exists()).toBe(false);
  }
});
