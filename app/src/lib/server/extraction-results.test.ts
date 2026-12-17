/** Developer display checks use made-up rows and never start a workflow. */
import { expect, test } from "bun:test";
import {
  artifactName,
  progress,
  runId,
} from "../../../../types/extraction-run";
import { pageWarnings, fieldWarnings } from "./provider-review";
import { approximateRow } from "../source-row";
import {
  reportTable,
  locations,
  displayField,
  displayRange,
  summarizeReview,
} from "./extraction-results";

test("the file endpoint accepts run artifacts without accepting storage paths", () => {
  for (const name of [
    "original.pdf",
    "document.json",
    "pages/2/index.json",
    "pages/2/image.png",
    "slots/3/12.json",
    "images/5.json",
  ])
    expect(artifactName.safeParse(name).success).toBe(true);
  for (const name of [
    "../original.pdf",
    "pages/../document.json",
    "slots/4/1.json",
    "execution.json",
    "/original.pdf",
    "pages/0/index.json",
    "pages/0/image.png",
    "pages/2/../image.png",
    "pages/1/other.png",
  ])
    expect(artifactName.safeParse(name).success).toBe(false);
  expect(runId.safeParse("../index").success).toBe(false);
});

test("a printed comparator and trailing zeroes survive the results table", () => {
  expect(
    displayField({ status: "reported", value: "<0.010", sourceIds: ["r1"] }),
  ).toBe("<0.010");
  expect(displayField({ status: "unverified", sourceIds: ["r2"] })).toBe(
    "unverified",
  );
  expect(displayField({ status: "missing" })).not.toBe(
    displayField({ status: "extraction_failed" }),
  );
});

test("chart hints preserve printed ranges and distinguish missing from failed extraction", () => {
  expect(displayRange({ status: "extraction_failed" }, true)).toBe(
    "Not extracted · See PDF chart",
  );
  expect(displayRange({ status: "missing" }, true)).toBe(
    "missing · See PDF chart",
  );
  expect(
    displayRange(
      { status: "reported", value: "1.00–2.00", sourceIds: ["r1"] },
      true,
    ),
  ).toBe("1.00–2.00");
  expect(displayRange({ status: "extraction_failed" }, false)).toBe(
    "Not extracted",
  );
});

test("the issue summary keeps unassigned pages and failed image review visible", () => {
  const review = summarizeReview({
    groups: [{ issues: [], unmatchedNotes: [{ page: 1 }] }],
    unassigned: [{ pages: [2], reason: "No specimen ID" }],
    visual: [{ page: 2, error: "Image review failed" }],
  });
  expect(review.issues.map((issue) => issue.title)).toEqual([
    "Page 1 · Unmatched comment",
    "Unassigned page 2",
    "Page 2 · Image review failed",
  ]);
  expect(review.issues[0].readings).toEqual([]);
  expect(review.issues[1].detail).toContain("No specimen ID");
  expect(review.issues[2].pages).toEqual([2]);
  expect(JSON.stringify(review.issues)).not.toContain("disagreed");
  expect(review.imagePages).toEqual([2]);
  expect(review.imageResponses).toEqual([]);
});

test("progress contains counters and timings without the reader output", () => {
  const event = { stage: "read", page: 2, slot: 1, elapsedMs: 15 } as const;
  expect(
    progress.parse({ ...event, output: { text: "synthetic note" } }),
  ).toEqual(event);
});

test("a field links only to its own verified sources across pages", () => {
  const bounds = { x: 0.1, y: 0.2, width: 0.05, height: 0.01 };
  const sources = new Map([
    [
      "a",
      {
        id: "a",
        text: "70",
        page: 1,
        verification: "native_text" as const,
        bounds,
      },
    ],
    [
      "b",
      {
        id: "b",
        text: "70",
        page: 3,
        verification: "native_text" as const,
        fragments: [{ index: 0 }],
      },
    ],
  ]);
  expect(
    locations(
      { status: "reported", value: "70", sourceIds: ["b", "a"] },
      sources,
    ),
  ).toEqual([
    { page: 3, fragment: 0, bounds: undefined },
    { page: 1, bounds, fragment: undefined },
  ]);
  expect(
    locations({ status: "unverified", sourceIds: ["a"] }, sources),
  ).toEqual([]);
});

test("an approximate row requires a matching fragment within the cited page", () => {
  const bounds = { x: 20, y: 50, width: 10, height: 10 };
  const input = {
    geometry: { width: 100, height: 200 },
    fragments: [{ id: "2.0", bounds }],
  };
  expect(approximateRow(input, 2, 0)).toEqual({
    x: 0,
    y: 0.25,
    width: 1,
    height: 0.05,
    center: 0.25,
  });
  expect(approximateRow(input, 1, 0)).toBeUndefined();
  expect(approximateRow(input, 2, 1)).toBeUndefined();
  bounds.y = 199;
  expect(approximateRow(input, 2, 0)).toBeUndefined();
  expect(approximateRow({}, 2, 0)).toBeUndefined();
});

test("review pills follow individual field statuses, leaving printed values and blanks alone", () => {
  const missing = { status: "missing" };
  const unreadable = { status: "unreadable", sourceIds: [] };
  const row = {
    id: "glucose",
    role: "current",
    name: { status: "reported", value: "Glucose", sourceIds: ["name"] },
    value: { status: "reported", value: "90", sourceIds: ["value"] },
    unit: { status: "unverified", sourceIds: ["unit"] },
    referenceRange: {
      status: "ambiguous",
      candidates: ["70-99", "70-95"],
      sourceIds: [],
    },
    flag: missing,
  };
  const table = reportTable({
    documentId: "doc",
    sha256: "a".repeat(64),
    extractionVersion: 1,
    pageCount: 1,
    reports: [
      {
        id: "report",
        laboratory: missing,
        accession: missing,
        reported: { original: missing },
        patient: {
          name: missing,
          dob: { original: missing },
          sex: missing,
          identifier: missing,
        },
        orderingProvider: missing,
        reportStatus: missing,
        sources: [
          { id: "name", page: 1, text: "Glucose", verification: "native_text" },
          { id: "value", page: 1, text: "90", verification: "native_text" },
          { id: "unit", page: 1, text: "mg/dL", verification: "unverified" },
        ],
        collections: [
          {
            id: "collection",
            collected: { original: unreadable },
            specimenId: missing,
            specimenType: missing,
            fasting: missing,
            panels: [
              {
                id: "panel",
                name: missing,
                observations: [
                  row,
                  {
                    ...row,
                    id: "other",
                    name: unreadable,
                    value: { status: "extraction_failed" },
                    unit: { status: "not_applicable" },
                    referenceRange: missing,
                    flag: unreadable,
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  });
  const collection = table.reports[0].collections[0];
  expect(collection.reviewDate).toEqual({ candidates: [], pages: [] });
  const [first, second] = collection.panels[0].observations;
  expect(first.review).toEqual({
    name: null,
    value: null,
    unit: { candidates: ["mg/dL"], pages: [1] },
    referenceRange: { candidates: ["70-99", "70-95"], pages: [] },
    flag: null,
  });
  expect(table.issues[0]).toMatchObject({
    title: "Report 1 · Collection date unreadable",
    pages: [],
    readings: [],
  });
  expect(table.issues[1]).toMatchObject({
    pages: [1],
    readings: [{ label: "Unverified transcription", text: "mg/dL" }],
  });
  expect(table.issues[2].readings.map((r) => r.text)).toEqual([
    "70-99",
    "70-95",
  ]);
  expect(first.unit).toBe("unverified");
  expect(first.citations.value[0].page).toBe(1);
  expect(first.citations.unit).toEqual([]);
  const empty = { candidates: [], pages: [] };
  expect(second.review).toEqual({
    name: empty,
    value: empty,
    unit: null,
    referenceRange: null,
    flag: empty,
  });
  expect(second.flagReported).toBe(false);
  const warnings = fieldWarnings(table);
  expect(warnings).toContain(
    "Report 1 · Glucose — Check unit, reference range in the PDF.",
  );
  expect(warnings.join(" ")).toContain("Collection date: unreadable");
  expect(warnings.join(" ")).not.toContain("70-95");
});

test("only assigned comments can be previewed and raw diagnostic fields stay private", () => {
  const review = {
    groups: [
      {
        issues: [],
        reportId: "r",
        unmatchedNotes: [
          {
            page: 2,
            variants: [
              { heading: "Comment", text: "possible text", raw: "private" },
            ],
          },
        ],
      },
    ],
    unassigned: [],
    visual: [],
  };
  expect(pageWarnings(review, [])[0].comments).toEqual([]);
  expect(
    pageWarnings(
      { ...review, unassigned: [{ pages: [2], reason: "unknown" }] },
      [{ id: "r" }],
    )[0].comments,
  ).toEqual([]);
  expect(pageWarnings(review, [{ id: "r" }])).toEqual([
    {
      page: 2,
      comments: ["Comment\npossible text"],
      message: "We couldn’t verify the full text of a comment against the PDF.",
    },
  ]);
});

test("review notices group issues by page and keep raw diagnostics private", () => {
  const warnings = pageWarnings(
    {
      groups: [
        {
          issues: [
            { page: 3, message: "private diagnosis" },
            { page: 3, message: "private duplicate" },
          ],
          unmatchedNotes: [],
        },
      ],
      unassigned: [{ pages: [2], reason: "private reason" }],
      visual: [
        {
          page: 1,
          readings: [
            {
              status: "unresolved",
              target: { name: "private name", field: "unit" },
            },
          ],
        },
        { page: 4, error: "private error" },
      ],
    },
    [],
  );
  expect(warnings.map((w) => w.page)).toEqual([1, 2, 3, 4]);
  expect(warnings[0].message).toContain("unit");
  expect(warnings[1].message).toContain("left out");
  expect(JSON.stringify(warnings)).not.toContain("private");
});

test("Playground keeps each issue's own evidence and excludes raw image responses", () => {
  const { issues } = summarizeReview({
    groups: [
      {
        issues: [{ page: 1, message: "Check the heading" }],
        unmatchedNotes: [
          {
            page: 2,
            variants: [
              { heading: "Comment", text: "First line" },
              { text: "Other reading" },
            ],
          },
        ],
      },
    ],
    unassigned: [{ pages: [3, 4], reason: "Missing specimen ID" }],
    visual: [
      {
        page: 5,
        readings: [
          {
            status: "micro_symbol",
            target: { name: "HDL-P", field: "unit", occurrence: 2 },
            prior: "μmol/L",
            visual: { reading: "µmol/L", raw: "secret" },
          },
          { status: "exact", target: { name: "Verified" } },
        ],
      },
    ],
  });
  expect(issues).toHaveLength(4);
  expect(issues[0]).toMatchObject({
    pages: [1],
    detail: "Check the heading",
    readings: [],
  });
  expect(issues[1].readings.map((r) => r.text)).toEqual([
    "Comment\nFirst line",
    "Other reading",
  ]);
  expect(issues[2].pages).toEqual([3, 4]);
  expect(issues[3].readings).toEqual([
    { label: "Initial reading", text: "μmol/L" },
    { label: "Image reading", text: "µmol/L" },
  ]);
  expect(JSON.stringify(issues)).not.toContain("secret");
});
