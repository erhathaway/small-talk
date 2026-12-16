import { test, expect } from "bun:test";
import { providerProgress } from "../../../../types/extraction-run";
import { trackReport } from "./report-progress";

test("provider activity excludes admin diagnostics and usage", () => {
  expect(
    providerProgress.parse({
      stage: "retrying",
      page: 2,
      slot: 1,
      attempt: 2,
      reason: "Rate limited",
      cost: 1,
      tokens: 127,
      elapsedMs: 320,
      retryAt: 1234,
    }),
  ).toEqual({ stage: "retrying", page: 2, slot: 1 });
  expect(
    providerProgress.parse({ stage: "review-failed", page: 1 }).stage,
  ).toBe("reviewed");
});

test("replays and parallel page checks count each reading once", () => {
  const update = trackReport();
  expect(update({ stage: "indexing" }).step).toBe(0);
  update({ stage: "indexed", pages: 2 });
  expect(update({ stage: "retrying", page: 2, slot: 1 }).retrying).toBe(true);
  for (const slot of [1, 1, 2, 3]) update({ stage: "read", page: 2, slot });
  update({ stage: "checked", page: 2 });
  expect(update({ stage: "checked", page: 2 })).toMatchObject({
    step: 1,
    readings: 3,
    expected: 6,
    checked: 1,
    retrying: false,
  });
  update({ stage: "reviewing", page: 2 });
  for (const slot of [1, 2, 3]) update({ stage: "read", page: 1, slot });
  expect(update({ stage: "checked", page: 1 })).toMatchObject({
    step: 2,
    reviewing: 1,
    checked: 2,
  });
  expect(update({ stage: "reviewed", page: 2 }).reviewing).toBe(0);
  expect(update({ stage: "assembling" }).step).toBe(3);
  expect(update({ stage: "saved" }).step).toBe(3);
});

test("later stages recover from lost messages without inventing a page total", () => {
  const update = trackReport();
  expect(update({ stage: "reading", page: 1, slot: 1 })).toMatchObject({
    step: 1,
    pages: 0,
  });
  update({ stage: "retrying", page: 1, slot: 1 });
  expect(update({ stage: "checked", page: 1 })).toMatchObject({
    readings: 3,
    retrying: false,
  });
  expect(update({ stage: "retrying", page: 1, slot: 1 }).retrying).toBe(false);
  update({ stage: "retrying", page: 1 });
  expect(update({ stage: "assembling" })).toMatchObject({
    step: 3,
    retrying: false,
  });
});
