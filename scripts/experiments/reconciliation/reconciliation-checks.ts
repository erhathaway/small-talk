/**
 * After grouping pages, check for missing or extra results and missing notes.
 * If a lab prints a number in both a table and a summary, we expect to find
 * both copies even though they may describe one measurement.
 *
 * For example, a page showing one new result and two historical ones needs
 * three matches. An older result must also have the right collection date.
 * Each match uses up one entry, so a single result cannot satisfy two checks.
 *
 * The report experiment includes these checks in review.json. They tell us
 * which reviewed results and passages survived grouping. Checking every unit
 * and range is a separate job for the completeness scorer.
 */

import { passages } from "../../../fixtures/labcorp/passages";
import { coverage } from "../../../fixtures/labcorp/coverage";
import type { LabReport, ReportedField } from "../../../types/lab-report";

// Grade the assembled reports only after the last page has been assigned.
// A recap still counts as a printed occurrence, even with an earlier match.
export function checkReport(id: string, report: LabReport, pages: number[]) {
  const sources = new Map(report.sources.map((s) => [s.id, s]));
  const first = (field: ReportedField) =>
    field.status === "reported" ? sources.get(field.sourceIds[0]) : undefined;
  const notes = report.notes?.map((n) => first(n.text)) ?? [];
  // List the results with the pages their citations actually point to. A
  // copied number from the right report but the wrong page still fails the
  // check.
  const points = report.collections.flatMap((c) =>
    c.panels.flatMap((panel) =>
      panel.observations.map((o) => ({
        page: first(o.value)?.page,
        name: first(o.name)?.text,
        value: first(o.value)?.text,
        historical: o.role === "historical",
        date: first(c.collected.original)?.text,
      })),
    ),
  );
  const missing: string[] = [];
  let checked = 0,
    matched = 0;
  for (const page of pages) {
    const expected = coverage[id][page - 1];
    for (const [name, value, date] of [
      ...expected.results,
      ...expected.history,
    ]) {
      const index = points.findIndex(
        (p) =>
          p.page === page &&
          p.name?.replaceAll("−", "-").toLowerCase() ===
            name.replaceAll("−", "-").toLowerCase() &&
          p.value === value &&
          p.historical === (date !== undefined) &&
          (!date || p.date === date),
      );
      if (index === -1) missing.push(page + " " + name);
      else {
        points.splice(index, 1);
        matched++;
      }
    }
    for (const [start, end] of passages[id + ":" + page] ?? []) {
      // One saved paragraph can contain several reviewed sentences. Check
      // that its cited text starts before or at the first piece of the
      // sentence and reaches the last one on the same page.
      const ok = notes.some(
        (s) =>
          s?.page === page &&
          s.fragments?.length &&
          s.fragments[0].index <= start &&
          s.fragments.at(-1)!.index >= end,
      );
      if (ok) checked++;
      else missing.push(page + " passage " + start);
    }
  }
  return {
    reportId: report.id,
    matched,
    passages: checked,
    missing,
    extra: points,
  };
}
