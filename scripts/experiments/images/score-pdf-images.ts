/**
 * Compare the first answer with a second look at the page image. The symbols
 * µ and μ can look identical on the page but are different characters. Count
 * those cases separately so we can see how often the text matched exactly.
 *
 *   bun run experiment:score-pdf-images labcorp 322000 <image-run> <layout-run>
 *
 * Replace the placeholders with the image timestamp first and the layout
 * timestamp second. Add --auto if the layout audit chose the questions for
 * the image run. Otherwise the scorer uses the fixed list.
 *
 * This runs offline. It saves the comparison in the image run folder, with
 * the layout timestamp in the filename. The times and costs it prints belong
 * to the original paid requests.
 */

import { reviewPages } from "./review-pages";
import { join } from "node:path";
import { samples } from "../../../fixtures/labcorp/samples";
import { trial } from "../../../fixtures/labcorp/visual-targets";
import rows from "../../../fixtures/labcorp/expected/additional-rows.json";
import { layoutCoverage } from "../../../types/pdf-page-extraction";
import { visualReview } from "../../../types/pdf-visual-review";
import { compareReading } from "../../../workflow/extract-lab-results-from-pdf/visual";

const [set, id, run, baseline, mode, ...extra] = Bun.argv.slice(2);
const selected = samples.filter(
  (s) => (mode || trial[s.id]) && (id === "--all" || id === s.id),
);
const valid = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/;
if (
  set !== "labcorp" ||
  !selected.length ||
  !valid.test(run) ||
  !valid.test(baseline) ||
  (mode !== undefined && mode !== "--auto") ||
  extra.length
)
  throw Error(
    "Usage: experiment:score-pdf-images labcorp <id|--all> <image-run> <layout-run> [--auto]",
  );
const root = join(import.meta.dir, "../../../outputs");
const totals = { pages: 0, fields: 0, exact: 0, microSymbol: 0, unresolved: 0 };
for (const sample of selected) {
  const pages = await reviewPages(sample, mode ? baseline : undefined);
  if (!Object.keys(pages).length) continue;
  const directory = join(root, "review-pdf-images/labcorp", sample.id, run);
  const checks = [];
  for (const [number, targets] of Object.entries(pages)) {
    const page = Number(number);
    const saved = await Bun.file(join(directory, number + ".json")).json();
    const original = await Bun.file(
      join(
        root,
        "check-pdf-completeness/labcorp",
        sample.id,
        baseline,
        number + ".json",
      ),
    ).json();
    // Check both readings against the same sample and page. Also check the
    // picture and the exact list of questions so an old review cannot
    // accidentally count toward a changed experiment.
    const png = await Bun.file(join(directory, number + ".png")).bytes();
    if (
      [saved, original].some(
        (r) => r.sha256 !== sample.sha256 || r.page !== page,
      ) ||
      original.context !== "layout" ||
      (saved.baseline && saved.baseline !== baseline) ||
      Bun.SHA256.hash(png, "hex") !== saved.imageHash ||
      !Bun.deepEquals(saved.targets, targets)
    )
      throw Error("Source mismatch for " + sample.id + " page " + page);
    const layout = layoutCoverage.parse(original.output);
    const review = visualReview.parse(saved.output);
    if (review.readings.length !== targets.length) process.exitCode = 1;
    totals.pages++;
    for (const target of targets) {
      const result = compareReading(target, review, layout);
      const ref = rows.filter(
        (r) => r.id === sample.id && r.page === page && r.name === target.name,
      )[target.occurrence - 1];
      const expected = target.field === "unit" ? ref?.unit : ref?.icon?.meaning;
      const panel = layout.results.filter((r) => r.name === target.name)[
        target.occurrence - 1
      ]?.panel;
      const samePanel =
        !ref?.panel || panel?.replace(/[①②③]+$/, "").trim() === ref.panel;
      // The readers could agree on the wrong row. Check the test section, the
      // earlier answer and the value beside the second answer against the
      // reviewed example before awarding credit.
      const passed =
        !!ref &&
        samePanel &&
        result.status !== "unresolved" &&
        result.prior === expected &&
        result.visual?.value === ref.value;
      checks.push({ page, ...result, expected, passed });
      totals.fields++;
      if (!passed) {
        totals.unresolved++;
        process.exitCode = 1;
      } else if (result.status === "exact") totals.exact++;
      else totals.microSymbol++;
    }
    console.log(sample.id, page, saved.elapsedMs, "ms", saved.costUsd, "USD");
  }
  await Bun.write(
    join(
      directory,
      (mode ? "auto-comparison-" : "comparison-") + baseline + ".json",
    ),
    JSON.stringify(checks, null, 2),
  );
}
console.log(totals);
