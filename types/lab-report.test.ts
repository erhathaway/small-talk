import { test, expect } from "bun:test";
import {
  labDocumentSchema,
  reportedFieldSchema,
  resultSourceSchema,
  type LabReport,
  type ReportedField,
} from "./lab-report";
import { labReportConsensusSchema } from "./extraction";
import { references } from "../fixtures/labcorp/references";
import additional from "../fixtures/labcorp/expected/additional-rows.json";

const missing = { status: "missing" } as const;
const failed = { status: "extraction_failed" } as const;

function report(id: string): LabReport {
  return {
    id,
    laboratory: failed,
    accession: failed,
    reported: { original: failed },
    patient: {
      name: failed,
      dob: { original: failed },
      sex: failed,
      identifier: failed,
    },
    orderingProvider: failed,
    reportStatus: failed,
    sources: [],
    collections: [
      {
        id: id + "-collection",
        collected: { original: failed },
        specimenId: failed,
        specimenType: failed,
        fasting: failed,
        panels: [{ id: id + "-panel", name: failed, observations: [] }],
      },
    ],
  };
}
function document(...reports: LabReport[]) {
  return {
    documentId: "doc",
    sha256: "a".repeat(64),
    extractionVersion: 1,
    pageCount: 10,
    reports,
  };
}
function cite(
  r: LabReport,
  value: string,
  page = 1,
  indices: number[] = [],
): ReportedField {
  const id = r.id + "-source-" + r.sources.length;
  r.sources.push({
    id,
    page,
    text: value,
    verification: "native_text",
    fragments: indices.map((index) => ({ index })),
  });
  return { status: "reported", sourceIds: [id], value };
}

test("the reviewed rows fit the field contract without losing printed text or repeated occurrences", () => {
  let total = 0;
  for (const fixture of references) {
    // Isolate physical pages so unrelated sample cases never share a collection.
    const byPage = new Map<number, LabReport>();
    const rows = [
      ...fixture.observations,
      ...additional.filter((row) => fixture.pdf.startsWith(row.id + "-")),
    ];
    for (const row of rows) {
      const r = byPage.get(row.page) ?? report(fixture.pdf + "-" + row.page);
      byPage.set(row.page, r);
      const observations = r.collections[0].panels[0].observations;
      const field = (
        value: string | null | undefined,
        column: number,
      ): ReportedField => {
        if (value == null) return missing;
        return cite(r, value, row.page, row.cells[column]!);
      };
      let unit = field(row.unit, 3);
      const visual = "ticks" in row || "bands" in row;
      if (visual && row.unit?.endsWith("mol/L") && unit.status === "reported") {
        const source = r.sources.at(-1)!;
        source.verification = "unverified";
        source.text = null;
        unit = { status: "unverified", sourceIds: unit.sourceIds };
      }
      if ("icon" in row && row.icon)
        r.sources.push({
          id: r.id + "-icon",
          verification: "unverified",
          page: row.page,
          text: null,
        });
      observations.push({
        id: "obs-" + total++,
        role: visual ? "recap" : "current",
        name: field(row.name, 0),
        value: field(row.value, 1),
        flag: field("flag" in row ? row.flag : null, 2),
        unit,
        ...("icon" in row && row.icon
          ? {
              iconMeaning: {
                status: "unverified" as const,
                sourceIds: [r.id + "-icon"],
              },
            }
          : {}),
        referenceRange: field(
          "referenceRange" in row ? row.referenceRange : row.range,
          4,
        ),
      });
    }
    const doc = document(...byPage.values());
    expect(labDocumentSchema.parse(doc)).toEqual(doc);
  }
  expect(total).toBe(191);
});

test("scope citations to one report and extraction, including nested chart and note fields", () => {
  const a = report("a"),
    b = report("b");
  const value = cite(a, "<0.10", 2);
  const obs = {
    id: "test",
    role: "current" as const,
    name: missing,
    value,
    unit: missing,
    flag: missing,
    referenceRange: missing,
    chart: {
      scale: missing,
      ticks: [value],
      bands: [],
      highlightedInterval: missing,
    },
  };
  a.collections[0].panels[0].observations.push(obs);
  const doc = document(a, b);
  expect(labDocumentSchema.safeParse(doc).success).toBe(true);
  b.notes = [{ kind: "footnote", text: value }];
  expect(labDocumentSchema.safeParse(doc).success).toBe(false);
  b.notes = [];
  a.sources[0].text = "0.1";
  expect(labDocumentSchema.safeParse(doc).success).toBe(false);
  a.sources[0].text = "<0.10";
  a.sources[0].verification = "unverified";
  expect(labDocumentSchema.safeParse(doc).success).toBe(false);
  a.sources[0].verification = "native_text";
  a.sources[0].page = 11;
  expect(labDocumentSchema.safeParse(doc).success).toBe(false);
  a.sources[0].page = 1;
  b.sources.push({ ...a.sources[0] });
  expect(labDocumentSchema.safeParse(doc).success).toBe(false);
});

test("distinct collections keep historical dates, citations and reference intervals", () => {
  const r = report("r");
  const current = r.collections[0],
    past = report("past").collections[0];
  r.collections.push(past);
  current.collected = { original: cite(r, "01/02/2025"), iso: "2025-01-02" };
  past.collected = { original: cite(r, "02/03/2024", 2), iso: "2024-02-03" };
  for (const c of r.collections) {
    c.panels[0].observations.push({
      id: c.id + "-obs",
      role: c === past ? "historical" : "current",
      name: cite(r, "Example"),
      value: cite(r, "0.90"),
      unit: missing,
      flag: missing,
      referenceRange: cite(r, c === past ? "0-1" : "0-2", 2),
    });
  }
  expect(labDocumentSchema.parse(document(r)).reports[0]).toEqual(r);
  past.collected.original = missing;
  expect(labDocumentSchema.safeParse(document(r)).success).toBe(false);
});

test("uncertainty cannot contain a silently accepted value", () => {
  for (const status of [
    "missing",
    "not_applicable",
    "unreadable",
    "ambiguous",
    "extraction_failed",
    "unverified",
  ]) {
    expect(
      reportedFieldSchema.safeParse({ status, value: "92", sourceIds: ["id"] })
        .success,
    ).toBe(false);
  }
  for (const sourceIds of [[], ["s", "s"]])
    expect(
      reportedFieldSchema.safeParse({
        status: "reported",
        value: "92",
        sourceIds,
      }).success,
    ).toBe(false);
  expect(
    reportedFieldSchema.safeParse({
      status: "ambiguous",
      candidates: ["1", "1"],
      sourceIds: [],
    }).success,
  ).toBe(false);
  expect(
    reportedFieldSchema.safeParse({
      status: "ambiguous",
      candidates: ["1", "7"],
      sourceIds: [],
    }).success,
  ).toBe(true);
});

test("reject invalid evidence geometry and empty spans", () => {
  const source = { id: "s", page: 1, text: "92", verification: "native_text" };
  expect(
    resultSourceSchema.safeParse({
      ...source,
      bounds: { x: 0.9, y: 0, width: 0.2, height: 0.1 },
    }).success,
  ).toBe(false);
  expect(
    resultSourceSchema.safeParse({
      ...source,
      fragments: [{ index: 2, span: { start: 3, end: 3 } }],
    }).success,
  ).toBe(false);
});

test("abstentions cannot be counted as votes for absence", () => {
  const vote = labReportConsensusSchema.shape.votes.element;
  const v = {
    row: "a",
    field: "flag",
    values: [null, null, "High"],
    supporters: [1, 2],
    abstained: [],
  };
  expect(vote.safeParse(v).success).toBe(true);
  expect(vote.safeParse({ ...v, abstained: [1] }).success).toBe(false);
});

test("a chart selection must refer to a printed band", () => {
  const r = report("chart");
  const interval = cite(r, "< 100"),
    label = cite(r, "Optimal");
  const chart = {
    scale: missing,
    ticks: [],
    bands: [{ interval, label }],
    highlightedInterval: interval,
  };
  r.collections[0].panels[0].observations.push({
    id: "result",
    role: "recap",
    name: cite(r, "LDL-C"),
    value: cite(r, "79"),
    unit: cite(r, "mg/dL"),
    flag: missing,
    referenceRange: missing,
    chart,
  });
  expect(labDocumentSchema.safeParse(document(r)).success).toBe(true);
  chart.highlightedInterval = cite(r, "100 - 129");
  expect(labDocumentSchema.safeParse(document(r)).success).toBe(false);
});
