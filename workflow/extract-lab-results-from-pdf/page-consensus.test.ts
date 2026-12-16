/**
 * Check how three readers can agree on a row even when each makes a different
 * mistake. One may copy the wrong number, another the wrong unit and the
 * third the wrong range. Each part can still have two readers who got it
 * right.
 *
 * These small made-up pages also let us test what happens when a reader skips
 * a row, copies it twice or puts the same tests in a different order. We
 * check which answers survive and which disagreements remain available for
 * review.
 */

import { test, expect } from "bun:test";
import { layoutCoverage } from "../../types/pdf-page-extraction";
import { pageConsensus, vote } from "./page-consensus";

const hash = "a".repeat(64);
const row = {
  name: "A",
  value: "1.00",
  unit: "mg/L",
  panel: "First",
  range: "0-1",
  flag: null,
  scale: null,
  bands: [],
  iconMeaning: null,
};
function slot(slot: number, results: (typeof row)[]) {
  return {
    slot,
    model: "test",
    responseId: String(slot),
    sha256: hash,
    page: 2,
    pages: [2],
    context: "layout",
    output: layoutCoverage.parse({
      results,
      notes: [],
      history: [],
      issues: [],
      specimen: null,
      dob: null,
      reported: null,
      collected: null,
    }),
  };
}
test("three unique responses must own the same physical page", () => {
  const slots = [slot(1, [row]), slot(2, [row]), slot(3, [row])];
  for (const patch of [
    { page: 3 },
    { pages: [1, 2] },
    { sha256: "other" },
    { slot: 2 },
    { responseId: "1" },
  ])
    expect(() =>
      pageConsensus(
        [...slots.slice(0, 2), { ...slots[2], ...patch }],
        hash,
        2,
        [],
      ),
    ).toThrow();
});
test("each field needs its own majority and missing rows abstain", () => {
  const result = pageConsensus(
    [
      slot(1, [{ ...row, value: "1" }]),
      slot(2, [{ ...row, unit: "g/L" }]),
      slot(3, [{ ...row, range: "0-2" }]),
    ],
    hash,
    2,
    [],
  );
  expect(result.output.results).toEqual([row]);
  expect(result.votes.find((v) => v.field === "value")?.supporters).toEqual([
    2, 3,
  ]);
  expect(vote([undefined, null, null]).value).toBeNull();
  expect(vote([undefined, null, "High"]).supporters).toEqual([]);
  const conflict = pageConsensus(
    [slot(1, [row]), slot(2, [{ ...row, value: "1" }]), slot(3, [])],
    hash,
    2,
    [],
  );
  expect(conflict.output.results).toHaveLength(0);
  expect(conflict.output.issues.length).toBeGreaterThan(0);
});
test("match repeated rows by panel and abstain on ambiguous duplicates", () => {
  const second = { ...row, panel: "Second", value: "0.1" };
  const result = pageConsensus(
    [slot(1, [row, second]), slot(2, [second, row]), slot(3, [row, row])],
    hash,
    2,
    [],
  );
  expect(result.output.results).toEqual([row, second]);
  expect(
    pageConsensus([slot(1, [row, row]), slot(2, []), slot(3, [])], hash, 2, [])
      .output.results,
  ).toEqual([]);
});
test("a single slot repeating a history entry cannot outvote the others", () => {
  const first = slot(1, []);
  const point = { name: "A", value: "9", date: null };
  first.output.history.push(point, point);
  const result = pageConsensus([first, slot(2, []), slot(3, [])], hash, 2, []);
  expect(result.output.history).toEqual([]);
  expect(result.history).toHaveLength(2);
});

test("a change in paragraph grouping keeps the raw notes for passage review", () => {
  const slots = [slot(1, []), slot(2, []), slot(3, [])];
  for (const [i, s] of slots.entries())
    s.output.notes.push({ heading: "Heading " + i, text: "Same passage." });
  const result = pageConsensus(slots, hash, 2, []);
  expect(result.output.notes).toEqual([]);
  expect(result.notes).toHaveLength(3);
});
