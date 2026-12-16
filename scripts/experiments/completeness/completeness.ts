/**
 * Check the list of results against the answer key for this page. Look for
 * anything the reader may have copied from a neighboring page. The separate
 * checks in audit.ts tell us whether we picked the right row.
 *
 * This offline check uses the reviewed list for each physical page. For
 * example, two identical glucose results in different panels count twice. A
 * page of notes can correctly have no results at all.
 *
 * We also look for short phrases selected from the lab’s notes. Finding a
 * phrase tells us that the reader covered the topic. The longer passage
 * checks in audit.ts help catch changes elsewhere in the sentence.
 */

import type { PageCoverage } from "../../../types/pdf-page-extraction";
import { coverage } from "../../../fixtures/labcorp/coverage";

const compact = (s: string) =>
  s.toLowerCase().replaceAll("−", "-").replace(/\s+/g, "");

// Consume each occurrence once. A set would hide a missing second measurement
// when the same analyte and value appear in two panels.
function compareOccurrences(expected: string[][], actual: string[][]) {
  const extra = actual.slice();
  const missing = expected.filter(([name, ...values]) => {
    const i = extra.findIndex(
      ([label, ...rest]) =>
        compact(label!) === compact(name!) &&
        JSON.stringify(rest) === JSON.stringify(values),
    );
    if (i < 0) return true;
    extra.splice(i, 1);
    return false;
  });
  return { total: expected.length, missing, extra };
}

export function checkCoverage(id: string, page: number, output: PageCoverage) {
  const expected = coverage[id]?.[page - 1];
  if (!expected)
    throw Error("Missing coverage reference for " + id + " page " + page);
  const results = compareOccurrences(
    expected.results,
    output.results.map((r) => [r.name, r.value]),
  );
  const history = compareOccurrences(
    expected.history,
    output.history.map((r) => [r.name, r.value, r.date ?? ""]),
  );
  // The same day can appear under several headings. Compare each label
  // independently so a correct collection date cannot fill in a missing
  // report date.
  const metadata = (["specimen", "dob", "collected", "reported"] as const)
    .filter(
      (key) =>
        expected[key]?.replaceAll("−", "-") !==
        output[key]?.replaceAll("−", "-"),
    )
    .map((key) => ({ key, expected: expected[key], actual: output[key] }));
  const notes = compact(
    output.notes.map((n) => [n.heading, n.text].join(" ")).join(" "),
  );
  const missingNotes = expected.notes.filter(
    (marker) => !notes.includes(compact(marker)),
  );
  return {
    results,
    history,
    metadata,
    noteCount: expected.notes.length,
    missingNotes,
  };
}

// A negative check for content imported from neighbors. Presence alone
// cannot verify the association between a test and a particular cell.
export function unsupportedOnPage(texts: string[], output: PageCoverage) {
  const page = compact(texts.join(" "));
  const values = new Set(texts);
  const issues: string[] = [];
  for (const r of output.results) {
    if (!page.includes(compact(r.name)) || !values.has(r.value))
      issues.push("result: " + r.name);
  }
  for (const h of output.history) {
    // A chart may print “575 (06/18/2024)” as a single piece. Count that as
    // evidence that both strings appear on the page even when neither appears
    // on its own.
    const combined = h.date && values.has(h.value + " (" + h.date + ")");
    if (
      !page.includes(compact(h.name)) ||
      (!combined && (!values.has(h.value) || (h.date && !values.has(h.date))))
    )
      issues.push("history: " + h.name);
  }
  if (
    output.specimen &&
    !texts.some((t) => compact(t) === compact(output.specimen!))
  )
    issues.push("specimen");
  for (const key of ["dob", "collected", "reported"] as const) {
    const date = output[key];
    if (date && !texts.some((t) => t === date || t.startsWith(date + " ")))
      issues.push(key);
  }
  return issues;
}
