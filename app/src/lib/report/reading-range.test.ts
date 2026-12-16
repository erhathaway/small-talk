import { expect, test } from "bun:test";
import { readingRange } from "./reading-range";

test("each report's own printed limits locate the reading", () => {
  expect(readingRange("4.90", "4.8 - 5.6")?.point).toBeCloseTo(27.5);
  expect(readingRange("5.7", "4.8 - 5.6")?.comparison).toBe("Above range");
  expect(readingRange("5.7", "5.7–6.0")).toEqual({
    point: 20,
    comparison: "In range",
  });
  expect(readingRange("6.0", "5.7–6.0")?.point).toBe(80);
  expect(readingRange("-2", "-1 - 1")).toEqual({
    point: 3,
    comparison: "Below range",
  });
  expect(readingRange("900", "0-1")?.point).toBe(97);
});

test("ambiguous measurements and thresholds remain text only", () => {
  for (const value of [
    "<5",
    ">90",
    "1:48",
    "Negative",
    "unverified",
    "",
    "4 H",
  ])
    expect(readingRange(value, "4-6")).toBeUndefined();
  for (const range of [
    "< 5",
    ">=90",
    "5-5",
    "7-3",
    "0-5 (adult)",
    "missing",
    "See PDF chart",
  ])
    expect(readingRange("4", range)).toBeUndefined();
});
