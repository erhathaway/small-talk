/**
 * Put the pages back together after reading them separately. First decide
 * which pages belong to the same report. Then check each result and note
 * against those pages.
 *
 * A page can be perfectly readable even when we cannot tell whose results it
 * contains. We keep those pages in review.json so a developer can investigate
 * without adding the results to the wrong report.
 *
 * Think of a report that lists glucose in a table and repeats it in a summary
 * chart two pages later. We want to show both places where it was printed
 * without suggesting that the lab drew blood twice. We keep both entries and
 * mark a matching summary as a recap when the evidence supports that link.
 *
 * For each group of pages, report-results.ts checks individual rows,
 * history.ts handles earlier measurements and citations.ts keeps track of the
 * sources. This file brings those pieces together and checks the finished
 * document before steps.ts saves it.
 */

import {
  labDocumentSchema,
  type LabReport,
  type ReportedField,
  type LabResult,
  type Collection,
} from "../../types/lab-report";
import { headerField, groupPages, type Page } from "./group-pages";
import { citations, failed, type Citations } from "./citations";
import { sourceSeparators, continuationHeader } from "./evidence";
import { historicalCollections } from "./history";
import { reportResult } from "./report-results";

// One reader may copy a long note as two paragraphs and another as one. Look
// for text they agree on even if the paragraph breaks differ.
function reportNotes(p: Page, e: Citations) {
  const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
  const words = p.fragments.map((i) => normalize(i.text));
  const candidates = [];
  const unmatched = [];
  const readings = p.notes.map(({ item, slots }) => ({
    item,
    slots,
    full: normalize([item.heading, item.text].join(" ")),
  }));
  // Two readers must include the passage, and it must appear in just one
  // place on the page so we know where to point.
  for (const { item, full } of readings) {
    // A heading may be part of the printed passage. A model can also
    // place several separate list items inside one note.
    const variants = [
      full,
      normalize(item.text),
      ...item.text
        .split("\n")
        .map(normalize)
        // Only try individual lines of at least 30 characters. A short
        // heading like “Results” can turn up in unrelated notes. This limit
        // does not apply to the complete note above.
        .filter((t) => t.length >= 30),
    ];
    let complete = false;
    for (const text of new Set(variants)) {
      const matches = [];
      for (let i = 0; i < words.length; i++) {
        if (!text.startsWith(words[i])) continue;
        let j = i,
          span = words[i];
        while (span.length < text.length && j + 1 < words.length)
          span += " " + words[++j];
        if (span === text || sourceSeparators(span) === text)
          matches.push({ i, j, text: span });
      }
      if (matches.length !== 1) continue;
      const match = matches[0];
      const supporting = new Set(
        readings
          .filter((n) =>
            [match.text, sourceSeparators(match.text)].some((t) =>
              (" " + n.full + " ").includes(" " + t + " "),
            ),
          )
          .flatMap((n) => n.slots),
      );
      if (supporting.size < 2) continue;
      candidates.push(match);
      if (text === full || text === normalize(item.text)) {
        complete = true;
        break;
      }
    }
    if (!complete) unmatched.push(item);
  }
  // One reader might quote the whole paragraph and another just the last
  // sentence. Keep the longer passage when it already includes the shorter
  // one, so the sentence appears once.
  const ranges = candidates.sort((a, b) => b.text.length - a.text.length);
  const unique = ranges.filter(
    (a, i) => !ranges.slice(0, i).some((b) => b.i <= a.i && b.j >= a.j),
  );
  const notes = unique
    .sort((a, b) => a.i - b.i)
    .map(({ i, j, text }) => ({
      kind: "unclassified" as const,
      text: e.cite(p, text, p.fragments.slice(i, j + 1)),
    }));
  return { notes, unmatched };
}

// Give each report its own list of citations. If two reports both say “105”,
// neither can use the other report’s page as proof.
function buildReport(pages: Page[]) {
  const id = "report-" + pages[0].page;
  const e = citations(id);
  function header(key: Parameters<typeof headerField>[1]): ReportedField {
    for (const page of pages) {
      const ref = headerField(page, key);
      if (ref)
        return e.cite(
          page,
          ref.text,
          [ref.item],
          true,
          ref.item.text === ref.text
            ? undefined
            : { start: 0, end: ref.text.length },
        );
    }
    return failed;
  }
  // A collection means a sample taken on one occasion. Start with the current
  // sample. Older results printed for comparison get their own entries so
  // they keep their original dates.
  const current: Collection = {
    id: id + "-collection",
    collected: { original: header("collected") },
    specimenId: header("specimen"),
    specimenType: failed,
    fasting: failed,
    panels: [],
  };
  const report: LabReport = {
    id,
    laboratory: failed,
    accession: failed,
    reported: { original: header("reported") },
    patient: {
      name: failed,
      dob: { original: header("dob") },
      sex: failed,
      identifier: failed,
    },
    orderingProvider: failed,
    reportStatus: failed,
    collections: [current],
    sources: e.sources,
    notes: [],
  };
  // A later chart may repeat a result already shown in a table. Look for the
  // same test and value on earlier pages. Keep both copies so we can still
  // point to each place the lab printed it.
  const previous = new Map<string, LabResult[]>();
  const unmatchedNotes = [];
  const key = (o: LabResult) =>
    o.name.status === "reported" && o.value.status === "reported"
      ? JSON.stringify([
          o.name.value.replace(/^CURRENT /i, "").toLowerCase(),
          o.value.value,
        ])
      : null;
  const repeats = [];
  for (const [i, p] of pages.entries()) {
    const headerItems = i
      ? continuationHeader(pages[i - 1].fragments, p.fragments)
      : [];
    const panelMap = new Map<string | null, (typeof current.panels)[number]>();
    const pageRows: LabResult[] = [];
    for (const [j, r] of p.output.results.entries()) {
      const title = r.panel?.replace(/[①②③]+$/, "").trim() ?? null;
      let panel = panelMap.get(title);
      if (!panel) {
        panel = {
          id: "p" + p.page + "-panel-" + j,
          name: e.literal(p, title),
          observations: [],
        };
        panelMap.set(title, panel);
        current.panels.push(panel);
      }
      const { observation: obs, summary } = reportResult(
        p,
        r,
        "p" + p.page + "-obs-" + j,
        headerItems,
        e,
      );
      panel.observations.push(obs);
      pageRows.push(obs);
      const k = key(obs);
      const matches = k ? previous.get(k) : undefined;
      if (matches) {
        const unit = obs.unit;
        const compatible = matches.every(
          (m) =>
            unit.status !== "reported" ||
            m.unit.status !== "reported" ||
            unit.value === m.unit.value,
        );
        if (summary && compatible) obs.role = "recap";
        repeats.push({ id: obs.id, possibleMatches: matches.map((m) => m.id) });
      }
    }
    // Only compare with earlier pages. Repetitions within a panel or
    // in two panels on one page retain their own printed occurrences.
    for (const obs of pageRows) {
      const k = key(obs);
      if (k) previous.set(k, [...(previous.get(k) ?? []), obs]);
    }
    const accession = p.fragments.find((f) =>
      /^Accessions?:\s*\d+$/i.test(f.text),
    );
    if (accession) {
      const start = accession.text.search(/\d/);
      report.accession = e.cite(
        p,
        accession.text.slice(start),
        [accession],
        true,
        { start, end: accession.text.length },
      );
    }
    report.collections.push(...historicalCollections(p, e));
    const { notes, unmatched } = reportNotes(p, e);
    report.notes!.push(...notes);
    if (unmatched.length)
      unmatchedNotes.push({ page: p.page, variants: unmatched });
  }
  return { report, repeats, unmatchedNotes };
}

// Check that every page is here, in order, and from the same PDF. A missing
// page could hide the start of another person’s report.
export function reconcile(
  documentId: string,
  sha256: string,
  extractionVersion: number,
  pageCount: number,
  pages: Page[],
) {
  if (
    pages.length !== pageCount ||
    pages.some((p, i) => p.page !== i + 1 || p.sha256 !== sha256)
  )
    throw Error("Expected one ordered consensus per physical page");
  const reports: LabReport[] = [];
  const groups = [];
  const unassigned = [];
  for (const group of groupPages(pages)) {
    const { report, repeats, unmatchedNotes } = buildReport(group.pages);
    const numbers = group.pages.map((p) => p.page);
    // In sample 322000 we can read potassium on page 6, but no sample number
    // connects it to page 5. Keep it available for review without adding it
    // to either report.
    if (group.reason)
      unassigned.push({
        pages: numbers,
        reason: group.reason,
        report: labDocumentSchema.shape.reports.element.parse(report),
      });
    else reports.push(report);
    groups.push({
      pages: numbers,
      reportId: report.id,
      reason: group.reason,
      repeats,
      unmatchedNotes,
      issues: group.pages.flatMap((p) =>
        p.output.issues.map((message) => ({ page: p.page, message })),
      ),
    });
  }
  return {
    document: labDocumentSchema.parse({
      documentId,
      sha256,
      extractionVersion,
      pageCount,
      reports,
    }),
    groups,
    unassigned,
  };
}
