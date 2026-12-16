/**
 * These tests build a small table in memory so we can move a single label or
 * change one character without editing a PDF. Each item has a position, just
 * like the pieces of text we get from a real report.
 *
 * The examples check that yesterday’s result cannot fill a blank today, that
 * a minus sign survives, and that three copies of the same answer cannot
 * stand in for three independent readings.
 */

import { expect, test } from "bun:test";
import {
  resolveEvidence,
  type Fields,
} from "../../../workflow/extract-lab-results-from-pdf/evidence";
import { compareSlots } from "./consensus";

function item(id: number, text: string, x: number, y: number) {
  return {
    id: "1." + id,
    text,
    width: 20,
    height: 10,
    transform: [10, 0, 0, 10, x, y],
    bounds: { x, y, width: 20, height: 10, estimated: false },
  };
}
// The last two numbers are the position across and up the page. The headings
// sit at height 500 and the row at 480. The “9” under the previous-result
// heading is a deliberate trap.
const headers = [
  item(1, "Current Result and Flag", 180, 500),
  item(2, "Previous Result and Date", 300, 500),
  item(3, "Units", 400, 500),
  item(4, "Reference Interval", 500, 500),
];
const row = [
  item(5, "Test−A", 20, 480),
  item(6, "<1.50", 170, 480),
  item(7, "Low", 220, 480),
  item(8, "9", 300, 480),
  item(9, "mg/dL", 400, 480),
  item(10, "2 − 5", 500, 480),
];
const page = [...headers, ...row];
const fields: Fields = ["Test-A", "<1.50", "Low", "mg/dL", "2 - 5"];

test("returns the original separators and never borrows a previous result", () => {
  const result = resolveEvidence(page, fields);
  expect(result?.fields).toEqual(["Test−A", "<1.50", "Low", "mg/dL", "2 − 5"]);
  expect(result?.cells).toEqual([[5], [6], [7], [9], [10]]);
  for (const value of ["9", "1.50", "<1.5", ">1.50", "−1.50"])
    expect(
      resolveEvidence(page, [fields[0], value, ...fields.slice(2)] as Fields),
    ).toBeNull();
  expect(
    resolveEvidence(
      page.filter((i) => i.id !== "1.6"),
      ["Test-A", "9", "Low", "mg/dL", "2 - 5"],
    ),
  ).toBeNull();
});

test("rejects changed flags, units, ranges, duplicated rows and signed endpoints", () => {
  for (const [i, v] of [
    [2, null],
    [3, "g/dL"],
    [4, "2 - 6"],
  ] as const) {
    const changed: Fields = [...fields];
    changed[i] = v;
    expect(resolveEvidence(page, changed)).toBeNull();
  }
  expect(
    resolveEvidence(
      [
        ...page,
        ...row.map((f, i) => item(20 + i, f.text, f.transform[4], 450)),
      ],
      fields,
    ),
  ).toBeNull();
  expect(
    resolveEvidence(
      [...page.slice(0, -1), item(10, "−2 − 5", 500, 480)],
      ["Test-A", "<1.50", "Low", "mg/dL", "-2 - 5"],
    ),
  ).toBeNull();
});

test("repeated calls need distinct responses, evidence and compatible cells", () => {
  const slots = [1, 2, 3].map((slot) => ({
    slot,
    page: 1,
    responseId: String(slot),
    textHash: "same",
    candidates: [
      {
        actual: fields,
        resolved: fields,
        evidence: [[5], [6], [7], [9], [10]],
        method: "exact",
      },
    ],
  }));
  expect(compareSlots(slots)[0]?.status).toBe("matched");
  expect(() => compareSlots([slots[0]!, slots[1]!, slots[1]!])).toThrow();
  slots[2]!.candidates[0]!.evidence[1] = [8];
  expect(compareSlots(slots)[0]?.status).toBe("unresolved");
  slots[2]!.candidates = [];
  expect(compareSlots(slots)[0]?.status).toBe("unresolved");
});
