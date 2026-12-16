/**
 * Some details are easier to see than to copy from the PDF text. For example,
 * an arrow beside a result may mean “high” according to the page’s legend.
 * Choose which details to ask about and record whether the second reader
 * agrees. The original reading stays intact.
 *
 * This file is used twice. Before the image request, we look for a chart unit
 * that conflicts with the printed text or a symbol whose meaning we cannot
 * find in the text. We send just those questions to review-pdf-image.ts.
 * Afterward we check that each reply refers to the same test, the same
 * appearance of that test on the page and the same result.
 *
 * For example, two units can look identical on screen but use different
 * characters for the micro symbol. We record that as its own outcome so a
 * developer can see exactly what differed without losing either spelling.
 */

import { chartEvidence } from "./chart";
import { resolveEvidence, type Fields, type Item } from "./evidence";
import type { VisualTarget, VisualReview } from "../../types/pdf-visual-review";
import type { LayoutCoverage } from "../../types/pdf-page-extraction";

// µ and μ can look identical in a picture. Record that difference separately
// and keep both original spellings. All other characters must match exactly.
export function compareReading(
  target: VisualTarget,
  review: VisualReview,
  layout: LayoutCoverage,
) {
  const { name, occurrence, field } = target;
  const matches = review.readings.filter(
    (r) => r.name === name && r.occurrence === occurrence && r.field === field,
  );
  // If the image reader answers the same question twice, we cannot tell which
  // answer it intended. Treat that like an unanswered question.
  const visual = matches.length === 1 ? matches[0] : null;
  const original = layout.results.filter((r) => r.name === name)[
    occurrence - 1
  ];
  const prior = original?.[field];
  // Two glucose rows can both use mg/dL. Also check the number beside the
  // unit so matching units alone cannot count as agreement.
  let status: "unresolved" | "exact" | "micro_symbol" = "unresolved";
  if (
    visual?.reading &&
    prior &&
    !visual.uncertainty &&
    visual.value === original.value
  ) {
    if (visual.reading === prior) status = "exact";
    else if (
      field === "unit" &&
      visual.reading.replace(/^µ/, "μ") === prior.replace(/^µ/, "μ")
    )
      status = "micro_symbol";
  }
  return { target, prior, visual, status };
}

// Use only the extraction and primary page. Fixture answers never select
// which fields get a second reading.
export function selectVisualTargets(
  results: LayoutCoverage["results"],
  items: Item[],
  header: Item[] = [],
) {
  const targets: VisualTarget[] = [];
  const occurrences = new Map<string, number>();
  for (const r of results) {
    const name = r.name;
    const occurrence = (occurrences.get(name) ?? 0) + 1;
    occurrences.set(name, occurrence);
    const panel = r.panel?.replace(/[①②③]+$/, "").trim() ?? null;
    const fields: Fields = [name, r.value, r.flag, r.unit, r.range];
    if (r.unit && !resolveEvidence(items, fields, header, panel)) {
      const chart = chartEvidence(items, fields, panel);
      if (chart && chart.fields[3] !== r.unit)
        targets.push({ name, occurrence, field: "unit" });
    }
    if (r.iconMeaning && !items.some((i) => i.text === r.iconMeaning)) {
      targets.push({ name, occurrence, field: "iconMeaning" });
    }
  }
  return targets;
}
