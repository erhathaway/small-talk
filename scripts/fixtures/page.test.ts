/**
 * Check the PDF reader offline using the committed sample reports. For each
 * reviewed row we already know which pieces of text contain the name, result,
 * unit and range. These tests check whether the reader finds those same
 * places.
 *
 * A copied PDF may start at page 2 of the original. The last test checks that
 * a link back to the original still lands on page 2 even though it is the
 * first page of the copy.
 */

import { expect, test } from "bun:test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import reference from "../../fixtures/labcorp/expected/322000-comprehensive-metabolic-panel.json";
import {
  extractWindow,
  inspectPage,
} from "../../workflow/extract-lab-results-from-pdf/page";

import { references } from "../../fixtures/labcorp/references";
import {
  resolveEvidence,
  type Fields,
} from "../../workflow/extract-lab-results-from-pdf/evidence";

for (const fixture of references) {
  test("locates reviewed cells in " + fixture.pdf, async () => {
    const data = await Bun.file(
      import.meta.dir + "/../../fixtures/labcorp/reports/" + fixture.pdf,
    ).bytes();
    const task = getDocument({
      data,
      standardFontDataUrl:
        import.meta.dir + "/../../node_modules/pdfjs-dist/standard_fonts/",
    });
    try {
      const doc = await task.promise;
      for (const n of new Set(fixture.observations.map((r) => r.page))) {
        const { fragments } = await inspectPage(await doc.getPage(n), n);
        for (const r of fixture.observations.filter((r) => r.page === n)) {
          const fields: Fields = [
            r.name,
            r.value,
            "flag" in r ? (r.flag ?? null) : null,
            r.unit,
            r.referenceRange,
          ];
          // Check both directions. The original spelling must lead to the
          // reviewed cells. Adding a zero must break the match, even when the
          // new number would mean the same thing mathematically.
          expect(resolveEvidence(fragments, fields)?.cells).toEqual(r.cells);
          expect(
            resolveEvidence(fragments, [
              r.name,
              r.value + "0",
              fields[2],
              r.unit,
              r.referenceRange,
            ]),
          ).toBeNull();
          for (const id of r.cells.flat())
            if (id !== null)
              expect(
                fragments.find((f) => f.id === n + "." + id)?.bounds?.height,
              ).toBeGreaterThan(5);
        }
      }
    } finally {
      await task.destroy();
    }
  });
}

test("window pages 1–3 preserve physical pages 2–4 and their fragment IDs", async () => {
  const data = await Bun.file(
    import.meta.dir + "/../../fixtures/labcorp/reports/" + reference.pdf,
  ).bytes();
  const source = getDocument({ data });
  try {
    const original = await source.promise;
    const pages = [2, 3, 4];
    const window = getDocument({ data: await extractWindow(original, pages) });
    try {
      const copy = await window.promise;
      expect(copy.numPages).toBe(pages.length);
      for (const [index, page] of pages.entries()) {
        const before = await inspectPage(await original.getPage(page), page);
        const after = await inspectPage(await copy.getPage(index + 1), page);
        expect(after.geometry).toEqual(before.geometry);
        expect(after.textHash).toBe(before.textHash);
        expect(after.pixels).toBe(before.pixels);
      }
    } finally {
      await window.destroy();
    }
  } finally {
    await source.destroy();
  }
});
