/** Use small, distinct readings so a missing or duplicated page is visible. */
import { expect, test } from "bun:test";
import { readingUsage, summarizeUsage } from "./usage";
import { completion } from "../../types/extraction-run";

test("a report includes its readers and image reviews while the run includes unassigned pages", () => {
  const usage = summarizeUsage(
    [
      [
        { tokens: 10, cost: 0.01 },
        { tokens: 20, cost: 0.02 },
        { tokens: 30, cost: 0.03 },
        { tokens: 40, cost: 0.04 },
      ],
      [{ tokens: 5, cost: 0.05 }],
      [{ tokens: 7, cost: 0.06 }],
      [{ tokens: 2, cost: 0.07 }],
    ],
    [
      { reportId: "first", pages: [1, 2] },
      { reportId: "unknown", pages: [3], reason: "Missing specimen" },
      { reportId: "last", pages: [4] },
    ],
  );
  const saved = completion.parse({ finished: 1, pages: 4, reports: 2, usage });
  expect(saved.usage?.total.tokens).toBe(114);
  expect(saved.usage?.total.cost).toBeCloseTo(0.28, 8);
  expect(saved.usage?.reports.first.tokens).toBe(105);
  expect(saved.usage?.reports.first.cost).toBeCloseTo(0.15, 8);
  expect(saved.usage?.reports.unknown).toBeUndefined();
  expect(saved.usage?.reports.last.tokens).toBe(2);
});

test("a missing price affects only the cost totals that include the reading", () => {
  const priced = readingUsage({
    usage: { totalTokens: 13 },
    costUsd: "0.00012345",
  });
  const unknown = readingUsage({ usage: { totalTokens: 7 }, costUsd: null });
  const result = summarizeUsage(
    [[priced], [unknown]],
    [{ reportId: "first", pages: [1] }],
  );
  expect(result.total).toEqual({ tokens: 20, cost: null });
  expect(result.reports.first).toEqual({ tokens: 13, cost: 0.00012345 });
  expect(readingUsage({ costUsd: 0 })).toEqual({ tokens: null, cost: 0 });
  expect(readingUsage({ costUsd: "" }).cost).toBeNull();
});
