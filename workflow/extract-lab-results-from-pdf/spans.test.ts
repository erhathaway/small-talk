/**
 * Check that taking a number and date out of a shared piece of text leaves
 * both exactly as the lab printed them. In “<1.50”, the less-than sign and
 * the final zero must both survive.
 *
 * The examples with two numbers or a word in parentheses check where the
 * helper should stop. An uncertain split would give us a citation that points
 * to the wrong characters.
 */

import { test, expect } from "bun:test";
import { historySpans } from "./spans";

test("preserves precision, comparators and exact offsets in merged history labels", () => {
  expect(historySpans("<1.50 (06/18/2024)")).toEqual({
    value: { start: 0, end: 5, text: "<1.50" },
    date: { start: 7, end: 17, text: "06/18/2024" },
  });
  expect(historySpans("1.50 2.50 (06/18/2024)")).toBeNull();
  expect(historySpans("575 (calculated)")).toBeNull();
});
