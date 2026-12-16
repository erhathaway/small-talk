/**
 * Validate the full document, including citation ownership, before sending
 * the table to the browser. Send only the locations needed to highlight a field.
 * Full notes and page text stay in the private files. Unassigned pages are intentionally absent from the table.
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

export function reportTable(input: unknown) {
  const doc = labDocumentSchema.parse(input);
  const issues: string[] = [];
  const reports = doc.reports.map((report, index) => {
    const sources = new Map(
      report.sources.map((source) => [source.id, source]),
    );
    return {
      id: report.id,
      laboratory:
        report.laboratory.status === "reported"
          ? report.laboratory.value
          : null,
      collections: report.collections.map((collection) => ({
        id: collection.id,
        collected: displayField(collection.collected.original),
        panels: collection.panels.map((panel) => ({
          id: panel.id,
          name:
            panel.name.status === "reported"
              ? panel.name.value
              : "Reported results",
          observations: panel.observations.map((row) => {
            const name = displayField(row.name);
            for (const [label, field] of [
              ["result", row.value],
              ["unit", row.unit],
              ["range", row.referenceRange],
              ["flag", row.flag],
            ] as const) {
              if (
                [
                  "unverified",
                  "unreadable",
                  "ambiguous",
                  "extraction_failed",
                ].includes(field.status)
              )
                issues.push(
                  "Report " +
                    (index + 1) +
                    " · " +
                    name +
                    " · " +
                    label +
                    " " +
                    displayField(field).toLowerCase(),
                );
            }
            return {
              id: row.id,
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
  const issues: string[] = [];
  for (const group of review.groups) {
    for (const issue of group.issues)
      issues.push("Page " + issue.page + " · " + issue.message);
    for (const note of group.unmatchedNotes)
      issues.push(
        "Page " +
          note.page +
          " · Unmatched note. See the review file for the original text.",
      );
  }
  for (const u of review.unassigned)
    issues.push("Unassigned page " + u.pages.join(", ") + " · " + u.reason);
  for (const item of review.visual) {
    imagePages.push(item.page);
    if (!item.error) imageResponses.push(item.page);
    if (item.error)
      issues.push("Page " + item.page + " · Image review failed.");
    for (const check of item.readings ?? [])
      if (check.status !== "exact")
        issues.push(
          "Page " +
            item.page +
            " · " +
            check.target.name +
            " · " +
            check.status.replaceAll("_", " "),
        );
  }
  return { imagePages, imageResponses, issues };
}
