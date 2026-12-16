/** Developer display checks use made-up rows and never start a workflow. */
import { expect, test } from "bun:test";
import {
  artifactName,
  progress,
  runId,
} from "../../../../types/extraction-run";
import { approximateRow } from "../source-row";
import {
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
  expect(review.issues.join(" ")).toContain("Unassigned page 2");
  expect(review.issues.join(" ")).not.toContain("disagreed");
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
