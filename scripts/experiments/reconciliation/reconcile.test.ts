/**
 * Give the report builder known readings and the original sample pages. This
 * isolates the decision about which pages belong together from the AI’s
 * ability to read the page. The tests run without a network connection.
 *
 * Sample 322000 is an important example. We can read the results on page 6
 * but cannot connect them to a particular sample. We expect to find that page
 * in developer review and no citations to it in either assigned report.
 */

import { test, expect } from "bun:test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { join } from "node:path";
import { samples } from "../../../fixtures/labcorp/samples";
import { coverage } from "../../../fixtures/labcorp/coverage";
import additional from "../../../fixtures/labcorp/expected/additional-rows.json";
import { references } from "../../../fixtures/labcorp/references";
import { inspectPage } from "../../../workflow/extract-lab-results-from-pdf/page";
import { reconcile } from "../../../workflow/extract-lab-results-from-pdf/reconcile";
import {
  groupPages,
  type Page,
} from "../../../workflow/extract-lab-results-from-pdf/group-pages";

// Each inner list is one group of pages. For sample 322000, [6] is a group we
// hold for review. The separate check below makes sure it never becomes a
// third assigned report.
const boundaries: Record<string, number[][]> = {
  "001453": [[1], [2]],
  "005009": [
    [1, 2],
    [3, 4],
    [5, 6],
  ],
  "081950": [[1], [2]],
  "120766": [[1], [2]],
  "123638": [
    [1, 2, 3, 4, 5],
    [6, 7, 8, 9, 10],
  ],
  "235010": [[1], [2]],
  "303756": [[1], [2]],
  "322000": [[1], [2, 3, 4, 5], [6]],
};

// Use the reviewed candidates as inputs. All citation locations must be
// recovered from the PDFs, with no reference IDs supplied to reconciliation.
test("reconcile physical pages, repeated panels, recaps and historical columns", async () => {
  let count = 0,
    historical = 0,
    recaps = 0;
  for (const sample of samples) {
    const root = join(import.meta.dir, "../../..");
    const fixture = references.find((f) => f.pdf.startsWith(sample.id))!;
    const data = await Bun.file(
      join(root, "fixtures/labcorp/reports", fixture.pdf),
    ).bytes();
    const task = getDocument({
      data,
      standardFontDataUrl: join(
        root,
        "node_modules/pdfjs-dist/standard_fonts/",
      ),
    });
    try {
      const pdf = await task.promise;
      const pages: Page[] = [];
      for (let n = 1; n <= pdf.numPages; n++) {
        const { fragments, geometry, canvas } = await inspectPage(
          await pdf.getPage(n),
          n,
        );
        const { specimen, dob, collected, reported, history } =
          coverage[sample.id][n - 1];
        const rows = [
          ...fixture.observations.filter((r) => r.page === n),
          ...additional.filter((r) => r.id === sample.id && r.page === n),
        ];
        const results = rows.map((r) => ({
          name: r.name,
          value: r.value,
          unit: r.unit,
          flag: "flag" in r ? (r.flag ?? null) : null,
          range: "referenceRange" in r ? r.referenceRange : r.range,
          panel: "panel" in r ? (r.panel ?? null) : null,
          iconMeaning: "icon" in r ? (r.icon?.meaning ?? null) : null,
          scale: "scaleText" in r ? (r.scaleText ?? null) : null,
          bands: [],
        }));
        pages.push({
          fragments,
          geometry,
          canvas,
          page: n,
          sha256: sample.sha256,
          context: "layout",
          votes: [],
          history: [],
          notes: [],
          sources: [],
          output: {
            specimen,
            dob,
            collected,
            reported,
            notes: [],
            issues: [],
            history: history.map(([name, value, date]) => ({
              name,
              value,
              date,
            })),
            results,
          },
        });
      }
      const run = () =>
        reconcile(sample.id, sample.sha256, 1, pdf.numPages, pages);
      const { document, groups, unassigned } = run();
      expect(groups.map((g) => g.pages)).toEqual(boundaries[sample.id]);
      expect(unassigned.map((u) => u.pages)).toEqual(
        sample.id === "322000" ? [[6]] : [],
      );
      expect(run().document).toEqual(document);
      for (const r of [
        ...document.reports,
        ...unassigned.map((u) => u.report),
      ]) {
        // A citation can point only to a page belonging to its own group.
        // Check the set-aside pages as carefully as the reports we show.
        const allowed = groups.find((g) => g.reportId === r.id)!.pages;
        expect(r.sources.every((s) => allowed.includes(s.page))).toBe(true);
        for (const c of r.collections)
          for (const panel of c.panels)
            for (const o of panel.observations) {
              expect(o.name.status).toBe("reported");
              expect(o.value.status).toBe("reported");
              if (o.role === "historical") {
                historical++;
                expect(c.collected.original.status).toBe("reported");
                expect(o.unit.status).not.toBe("reported");
              } else count++;
              if (o.role === "recap") recaps++;
            }
      }
      if (sample.id === "322000") {
        expect(document.reports[1].accession).toMatchObject({
          status: "reported",
          value: "30199290060",
        });
        expect(unassigned[0].report.collections[0].specimenId.status).not.toBe(
          "reported",
        );
        expect(
          unassigned[0].report.collections[0].collected.original.status,
        ).not.toBe("reported");
      }
      if (sample.id === "005009") {
        const second = pages[1];
        expect(() =>
          reconcile(sample.id, sample.sha256, 1, pdf.numPages, pages.slice(1)),
        ).toThrow();
        expect(() =>
          reconcile(sample.id, "wrong", 1, pdf.numPages, pages),
        ).toThrow();
        expect(() =>
          reconcile(sample.id, sample.sha256, 1, pdf.numPages, [
            pages[0],
            ...pages.slice(0, -1),
          ]),
        ).toThrow();
        const changed = {
          ...second,
          output: { ...second.output, dob: "01/01/2001" },
        };
        expect(groupPages([pages[0], changed])[1].reason).toBeDefined();
      }
    } finally {
      await task.destroy();
    }
  }
  expect({ count, historical, recaps }).toEqual({
    count: 191,
    historical: 10,
    recaps: 27,
  });
}, 15000);
