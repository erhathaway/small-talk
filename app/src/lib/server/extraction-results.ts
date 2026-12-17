/**
 * Validate the full document, including citation ownership, before sending
 * the table to the browser. Send only the locations needed to highlight a field.
 * Unverified candidates stay separate from display values and citations. Unassigned pages are intentionally absent from the table.
 */
import {
  labDocumentSchema,
  type ReportedField,
  type ResultSource,
} from "../../../../types/lab-report";
import { reviewSummary } from "../../../../types/extraction-run";

export function displayField(field: ReportedField) {
  if (field.status === "reported") return field.value;
  if (field.status === "not_applicable") return "—";
  if (field.status === "extraction_failed") return "Not extracted";
  return field.status.replaceAll("_", " ");
}

// Chart bands describe several possible categories. Keep the extraction
// status visible and never turn a highlighted band into a reference range.
export function displayRange(field: ReportedField, hasBands: boolean) {
  const value = displayField(field);
  if (!hasBands || field.status === "reported") return value;
  return field.status === "not_applicable"
    ? "See PDF chart"
    : value + " · See PDF chart";
}

// A result and its units can be printed in different places. Look up each
// field independently and keep every verified citation in report order.
export function locations(
  field: ReportedField,
  sources: Map<string, ResultSource>,
) {
  if (field.status !== "reported") return [];
  return field.sourceIds.flatMap((id) => {
    const source = sources.get(id);
    if (!source || source.verification === "unverified") return [];
    return [
      {
        page: source.page,
        bounds: source.bounds,
        fragment: source.fragments?.[0]?.index,
      },
    ];
  });
}

// A saved guess is useful for manual review but must never become a
// result, a range comparison or a verified highlight. Limit each preview
// to the field's own sources, even if adjacent cells share a PDF row.
export function fieldReview(
  field: ReportedField,
  sources: Map<string, ResultSource>,
) {
  if (
    field.status === "reported" ||
    field.status === "missing" ||
    field.status === "not_applicable"
  )
    return null;
  const candidates = new Set<string>(
    field.status === "ambiguous" ? field.candidates : [],
  );
  const pages = new Set<number>();
  if ("sourceIds" in field) {
    for (const id of field.sourceIds) {
      const source = sources.get(id);
      if (!source) continue;
      pages.add(source.page);
      if (
        field.status === "unverified" &&
        source.verification === "unverified" &&
        source.text
      )
        candidates.add(source.text);
    }
  }
  return { candidates: [...candidates], pages: [...pages] };
}

// Playground shows only the parts of an issue that help compare it with
// the PDF. Keep alternative readings out of the confirmed result columns.
type ReviewIssue = {
  title: string;
  pages: number[];
  detail: string;
  readings: { label: string; text: string }[];
};

export function reportTable(input: unknown) {
  const doc = labDocumentSchema.parse(input);
  const issues: ReviewIssue[] = [];
  const reports = doc.reports.map((report, index) => {
    const sources = new Map(
      report.sources.map((source) => [source.id, source]),
    );
    // Build the Playground entry and the pill from the same field so
    // collection dates receive the same review treatment as result cells.
    function reviewField(field: ReportedField, label: string) {
      const evidence = fieldReview(field, sources);
      if (!evidence) return null;
      issues.push({
        title: `Report ${index + 1} · ${label} ${displayField(field).toLowerCase()}`,
        pages: evidence.pages,
        detail: evidence.candidates.length
          ? "Compare the unverified text with the original PDF before using it."
          : "No readable candidate was saved for this field. Check the original PDF.",
        readings: evidence.candidates.map((text) => ({
          label: "Unverified transcription",
          text,
        })),
      });
      return evidence;
    }
    return {
      id: report.id,
      laboratory:
        report.laboratory.status === "reported"
          ? report.laboratory.value
          : null,
      collections: report.collections.map((collection) => ({
        id: collection.id,
        collected: displayField(collection.collected.original),
        reviewDate: reviewField(
          collection.collected.original,
          "Collection date",
        ),
        panels: collection.panels.map((panel) => ({
          id: panel.id,
          name:
            panel.name.status === "reported"
              ? panel.name.value
              : "Reported results",
          observations: panel.observations.map((row) => {
            const name = displayField(row.name);
            const review = {
              name: reviewField(row.name, "Biomarker"),
              value: reviewField(row.value, name + " · result"),
              unit: reviewField(row.unit, name + " · unit"),
              referenceRange: reviewField(
                row.referenceRange,
                name + " · range",
              ),
              flag: reviewField(row.flag, name + " · flag"),
            };
            return {
              id: row.id,
              review,
              role: row.role,
              flagReported: row.flag.status === "reported",
              valueReported: row.value.status === "reported",
              name,
              value: displayField(row.value),
              unit: displayField(row.unit),
              referenceRange: displayRange(
                row.referenceRange,
                !!row.chart?.bands.length,
              ),
              flag:
                row.flag.status === "missing" ? "—" : displayField(row.flag),
              citations: {
                name: locations(row.name, sources),
                value: locations(row.value, sources),
                unit: locations(row.unit, sources),
                referenceRange: locations(row.referenceRange, sources),
                flag: locations(row.flag, sources),
              },
            };
          }),
        })),
      })),
    };
  });
  return { reports, issues };
}

export function summarizeReview(input: unknown) {
  const review = reviewSummary.parse(input);
  const imagePages: number[] = [];
  const imageResponses: number[] = [];
  const issues: ReviewIssue[] = [];
  for (const group of review.groups) {
    for (const issue of group.issues)
      issues.push({
        title: `Page ${issue.page} · Reader concern`,
        pages: [issue.page],
        detail: issue.message,
        readings: [],
      });
    for (const note of group.unmatchedNotes) {
      const variants = note.variants ?? [];
      issues.push({
        title: `Page ${note.page} · Unmatched comment`,
        pages: [note.page],
        detail: variants.length
          ? "The full comment couldn’t be verified against the PDF. Compare the transcriptions below with the original page."
          : "The full comment couldn’t be verified. No transcription was saved for this page.",
        readings: variants.map(({ heading, text }) => ({
          label: "Unverified transcription",
          text: heading ? heading + "\n" + text : text,
        })),
      });
    }
  }
  for (const group of review.unassigned)
    issues.push({
      title:
        "Unassigned " +
        (group.pages.length === 1 ? "page " : "pages ") +
        group.pages.join(", "),
      pages: group.pages,
      detail:
        group.reason +
        ". Results from these pages were left out of the assigned reports.",
      readings: [],
    });
  for (const item of review.visual) {
    imagePages.push(item.page);
    if (!item.error) imageResponses.push(item.page);
    if (item.error)
      issues.push({
        title: `Page ${item.page} · Image review failed`,
        pages: [item.page],
        detail:
          "The image check did not finish. Check units and symbols directly on this page.",
        readings: [],
      });
    for (const check of item.readings ?? []) {
      if (check.status === "exact") continue;
      const target = check.target;
      const field =
        target.field === "unit"
          ? "unit"
          : target.field === "iconMeaning"
            ? "symbol meaning"
            : "image check";
      const occurrence =
        target.occurrence && target.occurrence > 1
          ? ` (occurrence ${target.occurrence})`
          : "";
      const readings: ReviewIssue["readings"] = [];
      if (check.prior)
        readings.push({ label: "Initial reading", text: check.prior });
      if (check.visual?.reading)
        readings.push({ label: "Image reading", text: check.visual.reading });
      issues.push({
        title: `Page ${item.page} · ${target.name}${occurrence} · ${field} · ${check.status.replaceAll("_", " ")}`,
        pages: [item.page],
        detail:
          check.status === "micro_symbol"
            ? "The readings use different characters for micro (µ and μ). They can look identical on screen."
            : "The image check couldn’t confirm this field. Compare any saved readings with the original PDF.",
        readings,
      });
    }
  }
  return { imagePages, imageResponses, issues };
}
