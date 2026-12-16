/**
 * Check saved answers against the sample report. Even a correct number can
 * come from the wrong row. In strict mode, both the answer and the spot it
 * came from must match the answer key.
 *
 *   bun run experiment:score-pdf-inputs labcorp 322000 <run-id>
 *
 * Replace <run-id> with the timestamp from experiment:compare-pdf-inputs. This
 * runs offline and writes scores.json beside the original answers. A
 * pdf-repeat run also produces consensus.json to show where its three readers
 * agreed.
 *
 * “Raw exact” counts rows whose words matched directly. “Verified” checks the
 * resolved text and the location it came from. Rows outside the reviewed set
 * are listed separately because we have no answer key for them.
 */

import { join } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { samples } from "../../../fixtures/labcorp/samples";
import { referenced, transcribed, variantSchema } from "./pdf-experiment";
import { inspectPage } from "../../../workflow/extract-lab-results-from-pdf/page";
import { compareSlots } from "./consensus";
import { score } from "./score";

const root = join(import.meta.dir, "../../..");
const [set, id, runId, mode, ...extra] = Bun.argv.slice(2);
const sample = samples.find((s) => s.id === id);
if (
  set !== "labcorp" ||
  !sample ||
  !runId ||
  !/^[0-9TZ.-]+$/.test(runId) ||
  !runId.includes("T") ||
  (mode && mode !== "--strict") ||
  extra.length
)
  throw Error(
    "Usage: experiment:score-pdf-inputs labcorp <id> <run-id> [--strict]",
  );
const filename = sample.id + "-" + sample.name + ".pdf";
const directory = join(
  root,
  "outputs/compare-pdf-inputs/labcorp",
  sample.id,
  runId,
);
const files = [...new Bun.Glob("*.json").scanSync(directory)].filter(
  (f) => f !== "scores.json" && f !== "consensus.json",
);
if (!files.length) throw Error("No saved responses for " + sample.id);
const data = await Bun.file(
  join(root, "fixtures/labcorp/reports", filename),
).bytes();
if (Bun.SHA256.hash(data, "hex") !== sample.sha256)
  throw Error("Fixture checksum mismatch");
const task = getDocument({
  data,
  standardFontDataUrl: join(root, "node_modules/pdfjs-dist/standard_fonts/"),
});
try {
  const doc = await task.promise;
  const scores = [];
  for (const file of files.sort()) {
    const run = await Bun.file(join(directory, file)).json();
    const variant = variantSchema.parse(run.variant);
    const { fragments, textHash } = await inspectPage(
      await doc.getPage(run.page),
      run.page,
    );
    // If the PDF reader starts numbering the words differently, a saved
    // reference to piece 112 could point at a new word even in the same PDF.
    // Check the original file and the numbered text before grading.
    if (run.sha256 !== sample.sha256 || run.textHash !== textHash)
      throw Error("Source or text index changed for " + file);
    const output = (variant === "pdf" ? transcribed : referenced).parse(
      run.output,
    );
    const result = score(
      filename,
      run.page,
      fragments,
      output,
      variant !== "pdf",
      fragments,
    );
    scores.push({
      file,
      slot: run.slot,
      responseId: run.responseId,
      page: run.page,
      textHash,
      ...result,
    });
    // An empty answer key cannot establish success. Strict mode also rejects
    // invented locations and any reviewed row without a verified match.
    // Continue writing the scores so the failure can be inspected.
    if (
      mode === "--strict" &&
      (!result.checks.length ||
        result.invalidIds.length ||
        result.checks.some((c) => !c.verified))
    )
      process.exitCode = 1;
    console.log(
      id,
      run.page,
      file,
      result.checks.filter((c) => c.status === "exact").length +
        "/" +
        result.checks.length,
      "raw exact",
      result.checks.filter((c) => c.verified).length,
      "verified",
      result.invalidIds.length,
      "invalid IDs",
      result.unscored.length,
      "outside reference set",
    );
  }
  if (files.some((f) => /^pdf-[123]\.json$/.test(f))) {
    const consensus = compareSlots(scores);
    await Bun.write(
      join(directory, "consensus.json"),
      JSON.stringify(consensus, null, 2),
    );
    console.log(
      consensus.filter((r) => r.status === "matched").length,
      "matched across all slots,",
      consensus.filter((r) => r.status === "unresolved").map((r) => r.name),
    );
  }
  await Bun.write(
    join(directory, "scores.json"),
    JSON.stringify(scores, null, 2),
  );
} finally {
  await task.destroy();
}
