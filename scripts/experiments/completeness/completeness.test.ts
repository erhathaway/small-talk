/**
 * Exercise the scorer with known answers and deliberately introduce mistakes.
 * We can check how it handles a dropped row, a date borrowed from the next
 * page or a chart scale copied into the unit field without asking a model to
 * make those mistakes for us.
 *
 * The longer check opens every sample PDF. It checks the reviewed locations
 * and compares the questions selected for image review with a list prepared
 * by hand. All of this runs offline.
 */

import { selectVisualTargets } from "../../../workflow/extract-lab-results-from-pdf/visual";
import { trial } from "../../../fixtures/labcorp/visual-targets";
import { test, expect } from "bun:test";
import { coverage } from "../../../fixtures/labcorp/coverage";
import { samples } from "../../../fixtures/labcorp/samples";
import { pageCoverage } from "../../../types/pdf-page-extraction";
import { checkCoverage, unsupportedOnPage } from "./completeness";
import additional from "../../../fixtures/labcorp/expected/additional-rows.json";
import { references } from "../../../fixtures/labcorp/references";
import { passageSupport, auditPassages, auditRows, auditLayout } from "./audit";
import {
  continuationHeader,
  type Item,
  separateSubtitle,
} from "../../../workflow/extract-lab-results-from-pdf/evidence";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { inspectPage } from "../../../workflow/extract-lab-results-from-pdf/page";

const empty = pageCoverage.parse({
  specimen: null,
  dob: null,
  collected: null,
  reported: null,
  results: [],
  history: [],
  notes: [],
  issues: [],
});
const row = {
  name: "Small LDL-P",
  value: "247",
  unit: "nmol/L",
  range: "<=527",
  flag: null,
  panel: null,
};

test("one repeated result cannot cover two printed occurrences", () => {
  const diff = checkCoverage("123638", 1, { ...empty, results: [row] });
  expect(
    diff.results.missing.filter(([name]) => name === row.name),
  ).toHaveLength(1);
  expect(diff.results.extra).toHaveLength(0);
});

test("a details page rejects current and historical results from its neighbor", () => {
  const leaked = {
    ...empty,
    results: [row],
    history: [{ name: "LDL-C", value: "79", date: "06/18/2024" }],
  };
  const diff = checkCoverage("123638", 8, leaked);
  expect(diff.results.extra).toHaveLength(1);
  expect(diff.history.extra).toHaveLength(1);
  expect(
    unsupportedOnPage(["Specimen ID:", "06/18/2024"], leaked),
  ).toHaveLength(2);
});

test("reported date stays absent on a continuation even if the collection date matches", () => {
  const diff = checkCoverage("123638", 2, { ...empty, reported: "06/18/2024" });
  expect(diff.metadata).toContainEqual({
    key: "reported",
    expected: null,
    actual: "06/18/2024",
  });
  expect(diff.missingNotes.length).toBeGreaterThan(0);
});

test("all reviewed occurrences have native evidence on their own physical page", async () => {
  let total = 0,
    passageCount = 0;
  for (const sample of samples) {
    const bytes = await Bun.file(
      import.meta.dir +
        "/../../../fixtures/labcorp/reports/" +
        sample.id +
        "-" +
        sample.name +
        ".pdf",
    ).bytes();
    const task = getDocument({
      data: bytes,
      standardFontDataUrl:
        import.meta.dir + "/../../../node_modules/pdfjs-dist/standard_fonts/",
    });
    try {
      const doc = await task.promise;
      let previous: Item[] = [];
      const pages = coverage[sample.id]!;
      expect(pages.length).toBe(doc.numPages);
      for (const [i, p] of pages.entries()) {
        const { fragments, canvas } = await inspectPage(
          await doc.getPage(i + 1),
          i + 1,
        );
        const page = i + 1;
        const rows = additional.filter(
          (r) => r.id === sample.id && r.page === page,
        );
        const original = references
          .find((f) => f.pdf.startsWith(sample.id + "-"))!
          .observations.filter((r) => r.page === page);
        const key = ([name, value]: string[]) =>
          name.replaceAll("−", "-").toLowerCase().replace(/\s/g, "") +
          "|" +
          value;
        expect(
          [...original, ...rows].map((r) => key([r.name, r.value])).sort(),
        ).toEqual(p.results.map(key).sort());
        const header = continuationHeader(previous, fragments);
        const results = rows.map((r) => ({ ...r, panel: r.panel ?? null }));
        const candidates = results.map(
          ({ name, value, unit, flag, range, panel, icon }) => ({
            name,
            value,
            unit,
            flag,
            range,
            panel,
            iconMeaning: icon?.meaning ?? null,
            scale: null,
            bands: [],
          }),
        );
        expect(selectVisualTargets(candidates, fragments, header)).toEqual(
          trial[sample.id]?.[page] ?? [],
        );
        if (sample.id === "123638" && page === 5) {
          // A matching first occurrence must not renumber the second one.
          candidates[1].unit = "nmoI/L";
          expect(
            selectVisualTargets(candidates, fragments).filter(
              (t) => t.name === "SMALL LDL-P",
            ),
          ).toEqual([{ name: "SMALL LDL-P", occurrence: 2, field: "unit" }]);
        }
        const checks = auditRows(
          sample.id,
          page,
          fragments,
          results,
          header,
          canvas,
        );
        for (const [j, check] of checks.entries()) {
          const ref = rows[j];
          expect(check.cells, JSON.stringify(ref)).toBe(true);
          if (ref.bands) expect(check.outline?.index).toBe(ref.highlight);
          expect(check.axis).not.toBe(false);
          expect(check.categories).not.toBe(false);
          if (ref.panelIds)
            expect(
              ref.panelIds
                .map(
                  (n) => fragments.find((f) => f.id === page + "." + n)?.text,
                )
                .join(" "),
            ).toBe(ref.panel!);
          // Printed units in some chart fonts disagree with native glyphs.
          const glyph = ref.ticks && ref.unit?.endsWith("mol/L");
          expect(check.verified).toBe(!glyph && !ref.bands && !ref.icon);
        }
        if (sample.id === "123638" && page === 9) {
          const row = results.find((r) => r.name === "LDL-C")!;
          const read = (ids: number[]) =>
            ids
              .map((n) => fragments.find((i) => i.id === page + "." + n)!.text)
              .join(" ");
          const bands = row.bands!.map((b, i) => ({
            label: read(b.label),
            interval: read(b.interval),
            highlighted: i === 1,
          }));
          const grade = () => {
            const layout = auditLayout(sample.id, page, fragments, [
              { ...row, scale: null, bands, iconMeaning: null },
            ]);
            return auditRows(
              sample.id,
              page,
              fragments,
              [row],
              header,
              canvas,
              layout,
            ).find((r) => r.name === row.name)!.verified;
          };
          expect(grade()).toBe(true);
          bands[1].highlighted = false;
          expect(grade()).toBe(false);
        }
        // Start with no notes to recover the reviewed words from the page.
        // Feed them back as a perfect reading before changing any words to
        // test the failure cases.
        const blocks = auditPassages(sample.id, page, fragments, []);
        const notes = blocks.map((b) => ({ heading: null, text: b.text }));
        expect(
          auditPassages(sample.id, page, fragments, notes).every(
            (b) => b.verified,
          ),
        ).toBe(true);
        passageCount += blocks.length;
        // This table continues across a page break. Changing the sample
        // number must stop us from borrowing the previous headings. Changing
        // “inaccurate” to “accurate” must also invalidate a passage even
        // though the rest matches.
        if (sample.id === "123638" && page === 2) {
          expect(header.length).toBeGreaterThan(0);
          expect(
            continuationHeader(
              previous,
              fragments.map((f) =>
                f.id === "2.20" ? { ...f, text: "different" } : f,
              ),
            ),
          ).toEqual([]);
          expect(
            auditRows(sample.id, page, fragments, results, []).some(
              (r) => r.verified,
            ),
          ).toBe(false);
          const variants = [0, 1, 2].map((i) =>
            notes.map((n) => ({ ...n, heading: "Heading " + i })),
          );
          expect(
            passageSupport(sample.id, page, fragments, variants)[0].verified,
          ).toEqual([1, 2, 3]);
          variants[1][0].text = variants[1][0].text.replace(
            "inaccurate",
            "accurate",
          );
          expect(
            passageSupport(sample.id, page, fragments, variants)[0].verified,
          ).toEqual([1, 3]);
          notes[0].text = notes[0].text.replace("inaccurate", "accurate");
          expect(
            auditPassages(sample.id, page, fragments, notes)[0].verified,
          ).toBe(false);
        }
        if (sample.id === "123638" && page === 5) {
          // The chart prints 0-100 as its scale. Moving those same characters
          // into the unit field should fail. A repeated test name also needs
          // its panel heading to tell the two results apart.
          const scale = results.find((r) => r.scale)!;
          expect(
            auditRows(
              sample.id,
              page,
              fragments,
              [{ ...scale, unit: "0-100" }],
              [],
            ).find((r) => r.name === scale.name)?.verified,
          ).toBe(false);
          const testRow = {
            ...scale,
            scale: "0-100",
            bands: [],
            iconMeaning: null,
          };
          expect(
            auditLayout(sample.id, page, fragments, [testRow])[0].matched,
          ).toBe(true);
          expect(
            auditLayout(sample.id, page, fragments, [
              { ...testRow, scale: null },
            ])[0].matched,
          ).toBe(false);
          const ambiguous = results.map((r) => ({ ...r, panel: null }));
          expect(
            auditRows(sample.id, page, fragments, ambiguous, []).some(
              (r) => r.name === "LDL SIZE" && r.verified,
            ),
          ).toBe(false);
        }
        previous = fragments;
        const output = {
          ...empty,
          ...p,
          results: p.results.map(([name, value]) => ({ ...row, name, value })),
          history: p.history.map(([name, value, date]) => ({
            name,
            value,
            date,
          })),
          notes: [],
        };
        expect(
          unsupportedOnPage(
            fragments.map((f) => f.text),
            output,
          ),
        ).toEqual([]);
        if (sample.id === "123638" && i === 8) {
          expect(
            separateSubtitle(fragments, "LDL-C (calculated)", "102")?.name,
          ).toBe("LDL-C");
          expect(
            separateSubtitle(fragments, "LDL-C (calculated)", "79"),
          ).toBeNull();
        }
        total += output.results.length;
      }
    } finally {
      await task.destroy();
    }
  }
  expect(total).toBe(191);
  expect(passageCount).toBe(72);
});
