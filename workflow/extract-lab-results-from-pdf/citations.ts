/**
 * Keep a list of places in this report where we found each answer. A result
 * can point back to its page and the exact words or numbers we read. If we
 * cannot confirm the text, we keep the lead for review without treating it as
 * a fact.
 *
 * Suppose a reader asks where “70 mg/dL” came from. The number and unit may
 * be printed in different columns. Each gets its own source ID, a short name
 * we can look up in this report’s list. Following the two links takes us to
 * the pieces of text that support each part of the answer.
 *
 * A citation can still be useful when drawing a highlight would be
 * misleading. If a number and a date share one text box, we can identify the
 * exact characters with a span. We leave out the rectangle when we cannot
 * draw it around just those characters.
 */

import type { ReportedField, ResultSource } from "../../types/lab-report";
import type { Page } from "./group-pages";
import type { Item } from "./evidence";

export const failed = { status: "extraction_failed" } as const;
export const missing = { status: "missing" } as const;
export const itemIndex = (i: Item) => Number(i.id.split(".")[1]);

export function citations(reportId: string) {
  const sources: ResultSource[] = [];
  function cite(
    p: Page,
    text: string | null,
    items: Item[],
    verified = true,
    span?: { start: number; end: number },
  ): ReportedField {
    const id = reportId + "-s" + (sources.length + 1);
    const { width, height } = p.geometry;
    const boxes = items.flatMap((i) =>
      i.bounds && !i.bounds.estimated ? [i.bounds] : [],
    );
    // If the PDF gives us a box around “98 (03/12/2025)”, highlighting the
    // entire box for just “98” would include the date. Keep the text link and
    // skip the highlight when we cannot draw it accurately.
    let bounds;
    if (boxes.length && boxes.length === items.length && !span) {
      const x = Math.min(...boxes.map((b) => b.x)) / width,
        y = Math.min(...boxes.map((b) => b.y)) / height;
      const right = Math.max(...boxes.map((b) => b.x + b.width)) / width,
        bottom = Math.max(...boxes.map((b) => b.y + b.height)) / height;
      if (
        x >= 0 &&
        y >= 0 &&
        right <= 1 &&
        bottom <= 1 &&
        right > x &&
        bottom > y
      )
        bounds = { x, y, width: right - x, height: bottom - y };
    }
    // A source ID links to an entry in this report’s list. We save a link
    // even for an uncertain reading so a developer can investigate it. Only a
    // checked match with text from the PDF gets a usable value.
    const supported = verified && !!text && items.length > 0;
    sources.push({
      id,
      page: p.page,
      text,
      verification: supported ? "native_text" : "unverified",
      bounds,
      fragments: items.map((i) => ({
        index: itemIndex(i),
        ...(span ? { span } : {}),
      })),
    });
    return supported
      ? { status: "reported", value: text, sourceIds: [id] }
      : { status: "unverified", sourceIds: [id] };
  }
  function at(p: Page, indices: number[]) {
    return indices.map((n) => {
      const i = p.fragments.find((f) => f.id === p.page + "." + n);
      if (!i) throw Error("Missing PDF item " + p.page + "." + n);
      return i;
    });
  }
  function literal(p: Page, text: string | null): ReportedField {
    if (!text) return failed;
    const items = p.fragments.filter((i) => i.text === text);
    return cite(p, text, items, items.length === 1);
  }
  return { sources, cite, at, literal };
}
export type Citations = ReturnType<typeof citations>;
