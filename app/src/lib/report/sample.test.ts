import { expect, test } from "bun:test";
import { position, rangeStatus, results } from "./sample";

test("the chart uses each row's inclusive limits", () => {
  for (const row of results) {
    const lower = { ...row, value: row.low };
    const upper = { ...row, value: row.high };
    expect(position(lower)).toBe(0);
    expect(position(upper)).toBe(100);
    expect(rangeStatus(lower)).toBe("Within range");
    expect(rangeStatus(upper)).toBe("Within range");
  }
});

test("outliers appear beyond the ticks without changing printed precision", () => {
  const row = results.find((r) => r.name === "Creatinine")!;
  expect(rangeStatus(row)).toBe("Above range");
  expect(position(row)).toBeGreaterThan(100);
  expect(row.value).toBe("1.50");
  const low = { ...row, value: "0.20" };
  expect(rangeStatus(low)).toBe("Below range");
  expect(position(low)).toBeLessThan(0);
});
