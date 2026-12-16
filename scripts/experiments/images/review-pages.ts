/**
 * Choose which questions to ask about each page image. Use the same list
 * every time for a fair comparison, or use the problems found during a
 * particular run. Check that the saved answers still match that run before
 * spending money.
 *
 * A target describes one question, such as the unit beside the second
 * appearance of a test. The target includes the name, which copy to look at
 * and the detail to read. The answer is kept out of the request.
 *
 * Both the paid reader and the offline scorer call this helper so they agree
 * about the questions. It only reads local files. It returns a list of
 * questions for each page that needs another look.
 */

import { join } from "node:path";
import {
  visualTarget,
  type VisualTarget,
} from "../../../types/pdf-visual-review";
import { coverage } from "../../../fixtures/labcorp/coverage";
import { trial } from "../../../fixtures/labcorp/visual-targets";

// A full layout audit includes empty pages. Reject stale selections before
// incurring any Gateway charges, even if the changed page had no targets.
export async function reviewPages(
  sample: { id: string; sha256: string },
  baseline?: string,
) {
  if (baseline === undefined) return trial[sample.id];
  if (!/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/.test(baseline))
    throw Error("Invalid layout run ID");
  const dir = join(
    import.meta.dir,
    "../../../outputs/check-pdf-completeness/labcorp",
    sample.id,
    baseline,
  );
  const audit = await Bun.file(join(dir, "coverage.json")).json();
  const pages: Record<number, VisualTarget[]> = {};
  if (!Array.isArray(audit) || audit.length !== coverage[sample.id].length)
    throw Error("Incomplete audit for " + sample.id);
  for (const [i, entry] of audit.entries()) {
    const page = i + 1;
    // The audit saved a fingerprint of the answer it checked. If a page was
    // reread afterward, the old questions may no longer apply. Score the full
    // set again before sending any pictures.
    const bytes = await Bun.file(join(dir, page + ".json")).bytes();
    const saved = JSON.parse(new TextDecoder().decode(bytes));
    if (
      entry.page !== page ||
      saved.page !== page ||
      saved.sha256 !== sample.sha256 ||
      saved.context !== "layout" ||
      entry.sourceHash !== Bun.SHA256.hash(bytes, "hex")
    )
      throw Error("Stale layout audit for " + sample.id + " page " + page);
    const targets = visualTarget.array().parse(entry.visualTargets);
    if (targets.length) pages[page] = targets;
  }
  return pages;
}
