// Compare like measurements in collection order. Preserve every source
// row, including ones that cannot participate in an endpoint calculation.
import type { AiReading, AiChange } from "../types/ai-labs";
import { aiReported } from "./ai-client";

const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const distinct = (values: (string | undefined)[]) => new Set(values).size > 1;

// Metric mass concentrations expressed in grams per litre. Unit case
// matters. Molar and activity units require analyte-specific knowledge.
const mass = new Map([
  ["g/L", 1],
  ["mg/L", 1e-3],
  ["mg/dL", 1e-2],
  ["g/dL", 10],
  ["µg/L", 1e-6],
  ["ug/L", 1e-6],
  ["ng/mL", 1e-6],
]);
export function aiCompareSeries(
  name: string,
  rows: AiReading[],
  samePatient = true,
): AiChange {
  const stop = (reason: string) => ({ name, comparable: false, reason });
  if (!samePatient) return stop("Reports may describe different people.");
  if (rows.length < 2) return stop("No matching result on both dates.");
  if (rows.some((r) => !r.date)) return stop("Collection date unavailable.");
  if (new Set(rows.map((r) => r.date)).size === 1)
    return stop("Only one distinct collection date.");
  if (
    rows.some((r) => !aiReported(r.laboratory)) ||
    [
      rows.map((r) => aiReported(r.laboratory)),
      rows.map((r) => aiReported(r.method)),
      rows.map((r) => aiReported(r.specimen)),
      rows.map((r) => aiReported(r.name)?.toLowerCase()),
    ].some(distinct)
  )
    return stop("Laboratory, assay or specimen equivalence is uncertain.");
  const samples = new Map<string, AiReading>();
  for (const row of rows) {
    const old = samples.get(row.date!);
    if (old) {
      // Only collapse an exact historical echo of a primary measurement.
      if (
        (old.role === "current") === (row.role === "current") ||
        aiReported(old.value) !== aiReported(row.value) ||
        aiReported(old.unit) !== aiReported(row.unit)
      )
        return stop("Multiple possible samples on the same date.");
      if (old.role === "current") continue;
    }
    samples.set(row.date!, row);
  }
  if (samples.size < 2) return stop("Only one distinct collection date.");
  const ordered = [...samples.values()].sort((a, b) =>
    a.date!.localeCompare(b.date!),
  );
  const unit = aiReported(ordered[0].unit);
  if (!unit) return stop("Missing or uncertain unit.");
  const values: number[] = [];
  let normalized = false;
  for (const row of ordered) {
    const raw = aiReported(row.value),
      original = aiReported(row.unit);
    if (!raw || !numeric.test(raw.trim()) || !Number.isFinite(Number(raw)))
      return stop("An exact numeric value is unavailable.");
    let value = Number(raw);
    if (original !== unit) {
      const from = original && mass.get(original),
        to = mass.get(unit);
      if (!from || !to) return stop("Incompatible or uncertain units.");
      value = value * (from / to);
      normalized = true;
    }
    values.push(value);
  }
  const first = values[0],
    last = values.at(-1)!;
  const delta = last - first;
  if (!Number.isFinite(delta))
    return stop("Difference outside numeric limits.");
  return {
    name,
    comparable: true,
    absoluteChange: delta,
    unit,
    normalized,
    percentageChange:
      first !== 0 && Number.isFinite((delta / first) * 100)
        ? (delta / first) * 100
        : undefined,
    direction:
      delta === 0 ? "unchanged" : delta > 0 ? "increasing" : "decreasing",
  };
}
