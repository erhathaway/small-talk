/**
 * Check whether the second reader answered the exact question we asked. A
 * matching unit is useful only when it belongs to the right result. These
 * examples change one detail at a time, such as the number beside the unit or
 * which copy of a repeated test the reader chose.
 *
 * The two micro symbols can look alike in an editor. The tests keep both
 * original strings and check that we distinguish that narrow difference from
 * spelling changes that could mean a different unit.
 */

import { test, expect } from "bun:test";
import { compareReading } from "./visual";
import type { LayoutCoverage } from "../../types/pdf-page-extraction";

const target = { name: "Example", occurrence: 1, field: "unit" } as const;
const reading = {
  ...target,
  value: "1.0",
  reading: "μmol/L",
  uncertainty: null,
};
const row = {
  name: target.name,
  value: "1.0",
  unit: "μmol/L",
  panel: null,
  range: null,
  flag: null,
  scale: null,
  bands: [],
  iconMeaning: null,
};
const layout: LayoutCoverage = {
  results: [row],
  specimen: null,
  dob: null,
  collected: null,
  reported: null,
  notes: [],
  issues: [],
  history: [],
};

test("unit comparison keeps both micro symbols and rejects other changes", () => {
  expect(compareReading(target, { readings: [reading] }, layout).status).toBe(
    "exact",
  );
  const micro = { ...reading, reading: "µmol/L" };
  const result = compareReading(target, { readings: [micro] }, layout);
  expect(result.status).toBe("micro_symbol");
  expect(result.visual?.reading).toBe("µmol/L");
  expect(result.prior).toBe("μmol/L");
  for (const unit of ["umol/L", "μmoI/L", "mmol/L", "μmol/l", null])
    expect(
      compareReading(
        target,
        { readings: [{ ...reading, reading: unit }] },
        layout,
      ).status,
    ).toBe("unresolved");
});

test("a missing, repeated, uncertain or mismatched reading stays unresolved", () => {
  for (const readings of [
    [],
    [reading, reading],
    [{ ...reading, value: "1" }],
    [{ ...reading, occurrence: 2 }],
    [{ ...reading, uncertainty: "blurred" }],
  ]) {
    expect(compareReading(target, { readings }, layout).status).toBe(
      "unresolved",
    );
  }
});

test("a legend reading must agree with the same occurrence", () => {
  const icon = { ...target, field: "iconMeaning", occurrence: 2 } as const;
  const review = {
    readings: [{ ...reading, ...icon, reading: "WITHIN GOAL" }],
  };
  expect(
    compareReading(icon, review, {
      ...layout,
      results: [row, { ...row, iconMeaning: "WITHIN GOAL" }],
    }).status,
  ).toBe("exact");
  expect(
    compareReading(icon, review, {
      ...layout,
      results: [{ ...row, iconMeaning: "WITHIN GOAL" }, row],
    }).status,
  ).toBe("unresolved");
});
