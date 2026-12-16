/**
 * Check saved answers for three different problems. Did we miss anything? Did
 * we copy it correctly? Can we point to the right place in the PDF?
 *
 * The command can fail even when every number is correct. For example, we may
 * still be unable to confirm a unit. Read coverage.json for the page-by-page
 * details.
 *
 *   bun run experiment:score-pdf-completeness labcorp 322000 <run-id>
 *
 * Replace <run-id> with a timestamp from experiment:check-pdf-completeness. For
 * a three-reader run, use --slot=1 to inspect one reader or --consensus to
 * compare all three. If you requested only page 2, append 2 here too.
 *
 * The scorer saves its checks alongside the readings. A full consensus check
 * also prepares the numbered page files that experiment:reconcile-pdf-reports
 * needs. Repeating the check costs nothing and can replace earlier scores.
 */

import { pageConsensus } from "../../../workflow/extract-lab-results-from-pdf/page-consensus";
import { selectVisualTargets } from "../../../workflow/extract-lab-results-from-pdf/visual";
import { join } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { samples } from "../../../fixtures/labcorp/samples";
import { coverage } from "../../../fixtures/labcorp/coverage";
import {
  layoutCoverage,
  pageCoverage,
} from "../../../types/pdf-page-extraction";
import { checkCoverage, unsupportedOnPage } from "./completeness";
import { passageSupport, auditRows, auditPassages, auditLayout } from "./audit";
import {
  continuationHeader,
  separateSubtitle,
  type Item,
} from "../../../workflow/extract-lab-results-from-pdf/evidence";
import { inspectPage } from "../../../workflow/extract-lab-results-from-pdf/page";
import { score } from "../inputs/score";

const root = join(import.meta.dir, "../../..");
const [set, id, runId, ...numbers] = Bun.argv.slice(2);
const mode = numbers[0]?.startsWith("--") ? numbers.shift() : undefined;
const slot = mode?.match(/^--slot=([123])$/)?.[1];
const selected = samples.filter((s) => id === "--all" || s.id === id);
if (
  set !== "labcorp" ||
  !selected.length ||
  (mode && !slot && mode !== "--consensus") ||
  !runId ||
  !/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/.test(runId) ||
  numbers.some((n) => !/^([1-9]\d*)$/.test(n)) ||
  (numbers.length && id === "--all")
)
  throw Error(
    "Usage: experiment:score-pdf-completeness labcorp <id|--all> <run-id> [--consensus|--slot=1|--slot=2|--slot=3] [pages...]",
  );

// Keep vote counts independent of the reference checks. All three slots can
// agree on the same incorrect reading.
const consensusStats = {
  unanimous: 0,
  split: 0,
  noMajority: 0,
  majorityPassages: 0,
  unanimousPassages: 0,
  exactMajorityPassages: 0,
  costUsd: 0,
};
const elapsed: number[] = [];
const totals = {
  pages: 0,
  visualPages: 0,
  visualFields: 0,
  results: 0,
  missing: 0,
  extra: 0,
  history: 0,
  missingHistory: 0,
  extraHistory: 0,
  metadata: 0,
  wrongMetadata: 0,
  notes: 0,
  missingNotes: 0,
  referenceRows: 0,
  verifiedRows: 0,
  matchedCells: 0,
  layoutRows: 0,
  matchedLayout: 0,
  passages: 0,
  verifiedPassages: 0,
  exactPassages: 0,
  axes: 0,
  verifiedAxes: 0,
  bandCharts: 0,
  verifiedBands: 0,
  verifiedOutlines: 0,
};
for (const sample of selected) {
  const filename = sample.id + "-" + sample.name + ".pdf";
  const directory = join(
    root,
    "outputs/check-pdf-completeness/labcorp",
    sample.id,
    runId,
    ...(slot ? ["slots", slot] : []),
  );
  const bytes = await Bun.file(
    join(root, "fixtures/labcorp/reports", filename),
  ).bytes();
  if (Bun.SHA256.hash(bytes, "hex") !== sample.sha256)
    throw Error(sample.id + " checksum mismatch");
  const task = getDocument({
    data: bytes,
    standardFontDataUrl: join(root, "node_modules/pdfjs-dist/standard_fonts/"),
  });
  try {
    const doc = await task.promise;
    const pages = coverage[sample.id];
    if (pages?.length !== doc.numPages)
      throw Error(sample.id + " needs one reference for every page");
    const checks = [];
    let previous: Item[] = [];
    // Read the requested physical pages, never just the files that happen to exist.
    for (const page of new Set(
      numbers.length ? numbers.map(Number) : pages.map((_, i) => i + 1),
    )) {
      const { fragments, canvas } = await inspectPage(
        await doc.getPage(page),
        page,
      );
      const path = join(directory, page + ".json");
      if (mode === "--consensus") {
        const slots = await Promise.all(
          [1, 2, 3].map((n) =>
            Bun.file(
              join(directory, "slots", String(n), page + ".json"),
            ).json(),
          ),
        );
        const group = pageConsensus(slots, sample.sha256, page, fragments);
        for (const v of group.votes) {
          if (v.supporters.length === 3) consensusStats.unanimous++;
          else if (v.supporters.length === 2) consensusStats.split++;
          else {
            consensusStats.noMajority++;
            process.exitCode = 1;
          }
        }
        const support = passageSupport(
          sample.id,
          page,
          fragments,
          slots.map((s) => s.output.notes),
        );
        for (const p of support) {
          if (p.verified.length >= 2) consensusStats.majorityPassages++;
          if (p.verified.length === 3) consensusStats.unanimousPassages++;
          if (p.exact.length >= 2) consensusStats.exactMajorityPassages++;
        }
        // The three readers run together, so the slowest one determines how
        // long we wait for that page. We still pay for all three. A missing
        // cost should not look like a free reading.
        const { sources } = group;
        elapsed.push(Math.max(...sources.map((s) => s.elapsedMs ?? NaN)));
        for (const s of sources)
          consensusStats.costUsd += s.costUsd == null ? NaN : Number(s.costUsd);
        if (
          (await Bun.file(path).exists()) &&
          !(await Bun.file(path).json()).sources
        )
          throw Error("Refusing to overwrite a model response");
        await Bun.write(
          path,
          JSON.stringify(
            {
              ...group,
              support,
            },
            null,
            2,
          ),
        );
      }
      const file = Bun.file(path);
      if (!(await file.exists()))
        throw Error("Missing response for " + sample.id + " page " + page);
      const saved = await file.json();
      if (
        saved.sha256 !== sample.sha256 ||
        saved.page !== page ||
        (slot && saved.slot !== Number(slot))
      )
        throw Error("Source mismatch for " + file.name);
      const output = (
        saved.context === "layout" ? layoutCoverage : pageCoverage
      ).parse(saved.output);
      // Check what the AI actually returned before fixing any differences in
      // spacing or punctuation. We want to know which matches needed help.
      const raw = checkCoverage(sample.id, page, output);
      const subtitles = output.results.map((r) =>
        separateSubtitle(fragments, r.name, r.value),
      );
      const resolved = output.results.map((r, i) => ({
        ...r,
        name: subtitles[i]?.name ?? r.name,
      }));
      const comparison = checkCoverage(sample.id, page, {
        ...output,
        results: resolved,
      });
      const unsupported = unsupportedOnPage(
        fragments.map((f) => f.text),
        { ...output, results: resolved },
      );
      const rows = score(
        filename,
        page,
        fragments,
        {
          observations: resolved.map((r) => ({
            ...r,
            comments: [],
            history: [],
          })),
          other: [],
          issues: [],
        },
        false,
        fragments,
      );
      let header: Item[] = [];
      if (page > 1 && fragments.some((f) => f.text.endsWith(" (Cont.)"))) {
        if (!previous[0]?.id.startsWith(page - 1 + "."))
          previous = (await inspectPage(await doc.getPage(page - 1), page - 1))
            .fragments;
        header = continuationHeader(previous, fragments);
      }
      previous = fragments;
      const layoutResults =
        saved.context === "layout"
          ? layoutCoverage.parse({ ...output, results: resolved }).results
          : null;
      // Choose what needs another look before opening the answer key.
      // Otherwise the test could tip off the reader about which answers are
      // wrong.
      const visualTargets = layoutResults
        ? selectVisualTargets(layoutResults, fragments, header)
        : undefined;
      const layout = layoutResults
        ? auditLayout(sample.id, page, fragments, layoutResults)
        : [];
      if (visualTargets?.length) {
        totals.visualPages++;
        totals.visualFields += visualTargets.length;
      }
      const additional = auditRows(
        sample.id,
        page,
        fragments,
        resolved,
        header,
        canvas,
        layout,
      );
      totals.layoutRows += layout.length;
      totals.matchedLayout += layout.filter((r) => r.matched).length;
      const passages = auditPassages(sample.id, page, fragments, output.notes);
      totals.exactPassages += passages.filter((p) => p.exact).length;
      totals.passages += passages.length;
      totals.verifiedPassages += passages.filter((p) => p.verified).length;
      totals.axes += additional.filter((r) => r.axis !== null).length;
      totals.verifiedAxes += additional.filter((r) => r.axis).length;
      totals.verifiedOutlines += additional.filter(
        (r) => r.categories && r.outline?.index === r.visual,
      ).length;
      totals.bandCharts += additional.filter(
        (r) => r.categories !== null,
      ).length;
      totals.verifiedBands += additional.filter((r) => r.categories).length;
      // The first examples cover familiar table rows. The additional checks
      // cover the rest, including repeated results and charts. If their
      // combined count disagrees with the page inventory, the score has the
      // wrong denominator.
      const referenceChecks = [...rows.checks, ...additional];
      const { results, history, metadata, noteCount, missingNotes } =
        comparison;
      if (referenceChecks.length !== results.total)
        throw Error("Incomplete row inventory for " + sample.id + " " + page);
      totals.pages++;
      totals.results += results.total;
      totals.missing += results.missing.length;
      totals.extra += results.extra.length;
      totals.history += history.total;
      totals.missingHistory += history.missing.length;
      totals.extraHistory += history.extra.length;
      // Check four details per page, including expected blanks. They are the
      // sample number, date of birth, collection date and report date.
      totals.metadata += 4;
      totals.wrongMetadata += metadata.length;
      totals.notes += noteCount;
      totals.missingNotes += missingNotes.length;
      totals.matchedCells += referenceChecks.filter((c) => c.cells).length;
      totals.referenceRows += referenceChecks.length;
      totals.verifiedRows += referenceChecks.filter((c) => c.verified).length;
      const unverified = referenceChecks.filter((c) => !c.verified);
      checks.push({
        page,
        unsupported,
        rawResults: raw.results,
        visualTargets,
        sourceHash: Bun.SHA256.hash(await file.bytes(), "hex"),
        subtitles: subtitles.filter(Boolean),
        ...comparison,
        columnHeader: header.map((i) => i.id),
        referenceChecks,
        passages,
        layout,
      });
      // Keep checking after the first problem so one run tells us about all
      // the pages we need to investigate.
      if (
        unsupported.length ||
        results.extra.length ||
        results.missing.length ||
        history.extra.length ||
        history.missing.length ||
        metadata.length ||
        missingNotes.length ||
        layout.some((r) => !r.matched) ||
        unverified.length ||
        passages.some((p) => !p.verified)
      ) {
        console.log(
          sample.id,
          page,
          JSON.stringify({
            ...comparison,
            unsupported,
            layoutErrors: layout.filter((r) => !r.matched).map((r) => r.name),
            missingPassages: passages
              .filter((p) => !p.verified)
              .map((p) => p.start),
            unverified: unverified.map((c) => c.name),
          }),
        );
        process.exitCode = 1;
      }
    }
    await Bun.write(
      join(
        directory,
        // A partial check gets its own filename so checking just page 2
        // cannot replace the full coverage.json used to select pages for
        // image review.
        numbers.length
          ? "coverage-" + numbers.join("-") + ".json"
          : "coverage.json",
      ),
      JSON.stringify(checks, null, 2),
    );
  } finally {
    await task.destroy();
  }
}
console.log(totals);
if (elapsed.length) {
  elapsed.sort((a, b) => a - b);
  // The median describes a typical page without letting a single slow request
  // dominate. For an even number of pages, average the two middle times.
  const medianMs =
    (elapsed[Math.floor((elapsed.length - 1) / 2)] +
      elapsed[Math.floor(elapsed.length / 2)]) /
    2;
  console.log({ ...consensusStats, medianMs });
}
