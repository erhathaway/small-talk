/**
 * A report may show last year’s glucose beside today’s result. Keep each
 * older value with the date printed for it. We cannot assume that the lab
 * used today’s units or reference range for an earlier test.
 *
 * Imagine the same date at the start of a table row with three test results
 * beside it. The printed date can support all three results. Each number,
 * however, needs its own place under the right test heading. That is why we
 * track which numbers we have already used.
 *
 * A graph can put a date in parentheses right beside a number instead. In
 * that layout spans.ts separates the two parts. Both layouts end up as
 * earlier measurements in the report, with links back to the places where we
 * found them.
 */

import type { Collection, ReportedField } from "../../types/lab-report";
import { failed, type Citations } from "./citations";
import type { Page } from "./group-pages";
import { historySpans } from "./spans";
import type { Item } from "./evidence";

// PDF.js stores the position of each piece of text in a list called
// transform. Entry 4 is the distance across the page and entry 5 is the
// height up the page. Larger y means higher. We use the original page units
// here, before zooming or making an image.
const y = (i: Item) => i.transform[5];
const center = (i: Item) => i.transform[4] + i.width / 2;

// The two observed layouts print the date in a table column or in
// parentheses beside a plotted value. Never join points on date alone.
export function historicalCollections(p: Page, e: Citations) {
  const groups = new Map<string, Collection>();
  const used = new Set<string>();
  for (const [offset, h] of p.output.history.entries()) {
    const possible = [];
    for (const value of p.fragments) {
      const spans = historySpans(value.text);
      if (spans && spans.date.text === h.date && spans.value.text === h.value) {
        // Here the value and date share a label on a graph. Look above and to
        // the left for the test name. The 65 below is a vertical search
        // distance in PDF units. It has nothing to do with the blood test
        // value.
        //
        // For example, on page 9 of sample 123638, “LDL-P” is 50.25 units
        // above “575 (06/18/2024)”. A limit of 40 would miss it. A much wider
        // search could pick up the heading of a different graph. The cutoff
        // is a layout estimate for these samples, and we still require one
        // matching label.
        const labels = p.fragments.filter(
          (i) =>
            i.text === h.name &&
            y(i) > y(value) &&
            y(i) - y(value) < 65 &&
            center(i) < center(value),
        );
        if (labels.length === 1)
          possible.push({ name: labels[0], date: value, value, spans });
      } else if (value.text === h.value) {
        // In a table the date sits to the left of the value. Allow less than
        // 2 units of vertical drift because text on the same printed line can
        // sit at slightly different heights.
        const dates = p.fragments.filter(
          (i) =>
            i.text === h.date &&
            Math.abs(y(i) - y(value)) < 2 &&
            center(i) < center(value),
        );
        // Look up the column for a nearby heading. On page 7 of sample 123638
        // the heading is about 11 or 21 units above the results. Staying
        // within 40 vertically and 5 of the column center horizontally allows
        // small shifts without searching the whole table.
        const labels = p.fragments.filter(
          (i) =>
            i.text === h.name &&
            y(i) > y(value) &&
            y(i) - y(value) < 40 &&
            Math.abs(center(i) - center(value)) < 5,
        );
        if (dates.length === 1 && labels.length === 1)
          possible.push({
            name: labels[0],
            date: dates[0],
            value,
            spans: null,
          });
      }
    }
    // A printed number can support only one point in the history. If we find
    // two possible places for it, or already used it for another point, leave
    // this reading unverified.
    const match =
      possible.length === 1 && !used.has(possible[0].value.id)
        ? possible[0]
        : null;
    if (match) used.add(match.value.id);
    // Several results can share a date printed once at the start of a row.
    // Group them by that exact piece of text. The same date printed elsewhere
    // may describe another sample.
    const id =
      "p" + p.page + "-history-" + (match?.date.id ?? "unknown-" + offset);
    const field = (
      text: string | null,
      item?: Item,
      span?: { start: number; end: number },
    ): ReportedField =>
      text
        ? e.cite(
            p,
            text,
            item ? [item] : [],
            !!item,
            span && { start: span.start, end: span.end },
          )
        : failed;
    let collection = groups.get(id);
    if (!collection) {
      collection = {
        id,
        collected: { original: field(h.date, match?.date, match?.spans?.date) },
        specimenId: failed,
        specimenType: failed,
        fasting: failed,
        panels: [{ id: id + "-panel", name: failed, observations: [] }],
      };
      groups.set(id, collection);
    }
    collection.panels[0].observations.push({
      id: id + "-point-" + offset,
      role: "historical",
      name: field(h.name, match?.name),
      value: field(h.value, match?.value, match?.spans?.value),
      flag: failed,
      referenceRange: failed,
      unit: failed,
    });
  }
  return [...groups.values()];
}
