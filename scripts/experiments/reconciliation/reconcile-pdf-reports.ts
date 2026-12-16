/**
 * Use saved page readings to check how we put reports together. We decide
 * which pages belong together before looking at the answer key. We also count
 * results held for review so we can tell an unassigned page from a missed
 * result.
 *
 *   bun run experiment:reconcile-pdf-reports labcorp 322000 <run-id>
 *
 * First score every page with --consensus. Replace <run-id> with the
 * timestamp from the completeness experiment. This command reads its combined
 * page files and the original PDF. It runs offline.
 *
 * Look under outputs/reconcile-pdf-reports/ for the same sample and
 * timestamp. document.json contains the assigned reports. review.json
 * explains how pages were grouped and lists any missing or extra results.
 */

import { checkReport } from "./reconciliation-checks";
import { join } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { samples } from "../../../fixtures/labcorp/samples";
import { labReportConsensusSchema } from "../../../types/extraction";
import { inspectPage } from "../../../workflow/extract-lab-results-from-pdf/page";
import { reconcile } from "../../../workflow/extract-lab-results-from-pdf/reconcile";

const [set, id, run, ...extra] = Bun.argv.slice(2);
const selected = samples.filter((s) => id === "--all" || id === s.id);
if (
  set !== "labcorp" ||
  !selected.length ||
  !/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/.test(run) ||
  extra.length
)
  throw Error(
    "Usage: experiment:reconcile-pdf-reports labcorp <id|--all> <consensus-run>",
  );
const root = join(import.meta.dir, "../../..");
for (const sample of selected) {
  const data = await Bun.file(
    join(
      root,
      "fixtures/labcorp/reports",
      sample.id + "-" + sample.name + ".pdf",
    ),
  ).bytes();
  if (Bun.SHA256.hash(data, "hex") !== sample.sha256)
    throw Error(sample.id + " checksum mismatch");
  const task = getDocument({
    data,
    standardFontDataUrl: join(root, "node_modules/pdfjs-dist/standard_fonts/"),
  });
  try {
    const pdf = await task.promise;
    const pages = [];
    // Walk through the actual PDF in order. A page with no lab values might
    // still identify the start of another report. Skipping it could join two
    // unrelated cases.
    for (let n = 1; n <= pdf.numPages; n++) {
      const file = Bun.file(
        join(
          root,
          "outputs/check-pdf-completeness/labcorp",
          sample.id,
          run,
          n + ".json",
        ),
      );
      if (!(await file.exists()))
        throw Error("Missing consensus for " + sample.id + " page " + n);
      const page = labReportConsensusSchema.parse(await file.json());
      const { canvas, geometry, fragments } = await inspectPage(
        await pdf.getPage(n),
        n,
      );
      pages.push({ ...page, canvas, geometry, fragments });
    }
    const { document, groups, unassigned } = reconcile(
      sample.id,
      sample.sha256,
      1,
      pdf.numPages,
      pages,
    );
    // Reuse the experiment timestamp in a separate output folder. Repeating
    // this command refreshes document.json and review.json and leaves the
    // original readings available for another comparison.
    const dir = join(
      root,
      "outputs/reconcile-pdf-reports/labcorp",
      sample.id,
      run,
    );
    await Bun.write(
      join(dir, "document.json"),
      JSON.stringify(document, null, 2),
    );
    // Count printed occurrences even on unassigned pages. A complete inventory
    // does not imply that every result is safe to display under a report.
    const reports = [...document.reports, ...unassigned.map((u) => u.report)];
    const checks = groups.map((g) =>
      checkReport(
        sample.id,
        reports.find((r) => r.id === g.reportId)!,
        g.pages,
      ),
    );
    await Bun.write(
      join(dir, "review.json"),
      JSON.stringify({ groups, unassigned, checks }, null, 2),
    );
    for (const c of checks)
      if (c.missing.length || c.extra.length) {
        console.error(sample.id, c);
        process.exitCode = 1;
      }
    console.log(
      sample.id,
      document.reports.length,
      "reports",
      groups.map((g) => g.pages.join(",")).join(" / "),
      unassigned.length,
      "unassigned",
    );
  } finally {
    await task.destroy();
  }
}
