/** Turn a private extraction review into page links and plain explanations.
 * Keep unconfirmed comment excerpts separate from facts and omit raw diagnostics. */
import { reviewSummary } from "../../../../types/extraction-run";
import type { reportTable } from "./extraction-results";

// A reader may have found only part of a note. There is no reliable way to
// attach it to a nearby result, even on a page with a single measurement.
export function pageWarnings(input: unknown, reports: { id: string }[]) {
  const review = reviewSummary.parse(input);
  const comments = new Map<number, Set<string>>();
  const excluded = new Set(review.unassigned.flatMap((group) => group.pages));
  const pages = new Map<number, Set<string>>();
  function add(page: number, message: string) {
    const messages = pages.get(page) ?? new Set<string>();
    messages.add(message);
    pages.set(page, messages);
  }
  for (const group of review.groups) {
    for (const note of group.unmatchedNotes) {
      add(
        note.page,
        "We couldn’t verify the full text of a comment against the PDF.",
      );
      // Only show candidate comments from a report assigned to this upload.
      // Preserve line breaks and keep raw responses out of the browser.
      if (
        excluded.has(note.page) ||
        !reports.some((report) => report.id === group.reportId)
      )
        continue;
      const candidates = comments.get(note.page) ?? new Set<string>();
      for (const variant of note.variants ?? []) {
        if (variant.text.trim())
          candidates.add(
            [variant.heading, variant.text].filter(Boolean).join("\n"),
          );
      }
      comments.set(note.page, candidates);
    }
    for (const issue of group.issues) {
      // Recognize the workflow's own messages. Free-form reader notes can
      // include private text and cannot establish which field was wrong.
      const message = issue.message;
      if (message.startsWith("No majority for page collected"))
        add(issue.page, "The readers disagreed on the collection date.");
      else if (message.startsWith("No majority for page reported"))
        add(issue.page, "The readers disagreed on the report date.");
      else if (message.startsWith("No majority for page "))
        add(
          issue.page,
          "The readers disagreed on identifying information in the report header.",
        );
      else if (
        /^(No majority for |No complete majority for |Unmatched occurrence )\[/.test(
          message,
        )
      )
        add(
          issue.page,
          "The readers couldn’t agree on a complete result. A reading may be missing.",
        );
      else
        add(
          issue.page,
          "A reader raised a concern about this page. Compare it with the extracted report.",
        );
    }
  }
  for (const group of review.unassigned)
    for (const page of group.pages)
      add(
        page,
        "We couldn’t tell which report this page belongs to, so its results were left out.",
      );
  for (const item of review.visual) {
    if (item.error)
      add(
        item.page,
        "The page image couldn’t be checked for units or symbols.",
      );
    for (const check of item.readings ?? []) {
      if (check.status !== "unresolved") continue;
      add(
        item.page,
        check.target.field === "unit"
          ? "A unit couldn’t be confirmed from the page image."
          : check.target.field === "iconMeaning"
            ? "The meaning of a result symbol couldn’t be confirmed from the page image."
            : "A detail couldn’t be confirmed from the page image.",
      );
    }
  }
  return [...pages]
    .sort(([a], [b]) => a - b)
    .map(([page, messages]) => ({
      page,
      message: [...messages].join(" "),
      comments: [...(comments.get(page) ?? [])],
    }));
}

// Use the same statuses as the pills. A blank in the original is intentional.
export function fieldWarnings(table: ReturnType<typeof reportTable>) {
  const messages = new Set<string>();
  for (const [index, report] of table.reports.entries()) {
    for (const collection of report.collections) {
      const label = "Report " + (index + 1);
      if (collection.reviewDate)
        messages.add(label + " · Collection date: " + collection.collected);
      for (const panel of collection.panels) {
        for (const row of panel.observations) {
          const fields = [];
          if (row.review.name) fields.push("biomarker name");
          if (row.review.value) fields.push("result");
          if (row.review.unit) fields.push("unit");
          if (row.review.referenceRange) fields.push("reference range");
          if (row.review.flag) fields.push("flag");
          if (fields.length)
            messages.add(
              label +
                (row.review.name ? "" : " · " + row.name) +
                " — Check " +
                fields.join(", ") +
                " in the PDF.",
            );
        }
      }
    }
  }
  return [...messages];
}
