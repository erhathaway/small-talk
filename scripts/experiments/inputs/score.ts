/**
 * Turn copied words and numbered text selections into rows we can compare.
 * First work out which parts of the PDF support each answer. Only then open
 * the answer key for comparison.
 *
 * For a direct reading, the AI gives us “mg/dL” and we search for it beside
 * the result. For a numbered selection, the AI gives us a location such as
 * 112 and we look up the text there. Both paths leave a record of the words
 * and their locations so the same checks can grade them.
 *
 * This helper runs offline. The input comparison and the completeness
 * experiment both use it to check the original set of reviewed rows.
 */

import {
  resolveEvidence,
  comparisonName,
  type Fields,
} from "../../../workflow/extract-lab-results-from-pdf/evidence";
import type { inspectPage } from "../../../workflow/extract-lab-results-from-pdf/page";
import { references } from "../../../fixtures/labcorp/references";
import type { Extraction } from "./pdf-experiment";
import { historySpans } from "../../../workflow/extract-lab-results-from-pdf/spans";

export function score(
  filename: string,
  page: number,
  fragments: { id: string; text: string }[],
  output: Extraction,
  usesIds: boolean,
  indexed?: Awaited<ReturnType<typeof inspectPage>>["fragments"],
) {
  const index = new Map(
    fragments.map((f) => [Number(f.id.split(".")[1]), f.text]),
  );
  const used = new Set<number>();
  // Gather references from every part of the answer, including comments and
  // older results. An invented number in a note would be easy to miss if we
  // checked only the current value.
  function collect(value: unknown) {
    if (typeof value === "number") used.add(value);
    if (value && typeof value === "object")
      Object.values(value).forEach(collect);
  }
  collect(output);
  // If the model picked three pieces of text and one does not exist, do not
  // stitch the other two together. A partial phrase can give the answer a
  // different meaning.
  const text = (field: string | number[] | null) => {
    if (!Array.isArray(field)) return field;
    if (!field.every((id) => index.has(id))) return null;
    return field.map((id) => index.get(id)).join(" ");
  };
  const expected =
    references.find((r) => r.pdf === filename)?.observations ?? [];
  const candidates = output.observations.map((row) => {
    const fields = [row.name, row.value, row.flag, row.unit, row.range];
    const actual = fields.map(text);
    // Resolve the model output without any expected text or reference IDs.
    const match =
      !usesIds && indexed && actual[0]
        ? resolveEvidence(indexed, actual as Fields)
        : null;
    return {
      actual,
      evidence: usesIds ? fields : (match?.cells ?? null),
      resolved: match?.fields ?? actual,
      method: usesIds ? "fragment_ids" : (match?.method ?? "unresolved"),
    };
  });
  // Require a unique matching row. Repeated names need more context than this
  // single-page trial can establish.
  const checks = expected
    .filter((r) => r.page === page)
    .map((r) => {
      const matches = candidates.filter(
        (o) => comparisonName(o.actual[0] ?? "") === comparisonName(r.name),
      );
      const row = matches[0];
      if (!row || matches.length !== 1)
        return { name: r.name, status: row ? "duplicate" : "missing" };
      const { actual, evidence, resolved, method } = row;
      const wanted = [
        r.name,
        r.value,
        "flag" in r ? (r.flag ?? null) : null,
        r.unit,
        r.referenceRange,
      ];
      return {
        name: r.name,
        status: actual.every((v, i) => v === wanted[i]) ? "exact" : "mismatch",
        actual,
        resolved,
        method,
        verified:
          resolved.every((v, i) => v === wanted[i]) &&
          JSON.stringify(evidence) === JSON.stringify(r.cells),
        evidence,
        cells: evidence
          ? JSON.stringify(evidence) === JSON.stringify(r.cells)
          : null,
      };
    });
  // A plotted label can contain both the value and the date. When both point
  // to the same item, require distinct spans instead of crediting the full
  // text twice.
  const history = output.observations.flatMap((row) =>
    row.history.map((h) => {
      const shared =
        Array.isArray(h.value) &&
        h.value.length === 1 &&
        JSON.stringify(h.value) === JSON.stringify(h.date);
      const raw = text(h.value);
      const spans = shared && raw ? historySpans(raw) : null;
      return {
        name: text(row.name),
        value: spans?.value.text ?? (shared ? null : raw),
        date: spans?.date.text ?? (shared ? null : text(h.date)),
        shared,
        spans,
      };
    }),
  );
  return {
    checks,
    candidates,
    unscored: candidates
      .filter(
        (c) =>
          !checks.some(
            (check) =>
              comparisonName(check.name) === comparisonName(c.actual[0] ?? ""),
          ),
      )
      .map((c) => c.actual[0]),
    history,
    invalidIds: [...used].filter((i) => !index.has(i)),
    unusedIds: usesIds ? [...index.keys()].filter((i) => !used.has(i)) : null,
  };
}
