import { z } from "zod";

// Synthetic design example. Keep printed precision separate from chart arithmetic.
const decimal = z
  .string()
  .regex(/^\d+(?:\.\d+)?$/)
  .refine((value) => Number.isFinite(Number(value)));
const observation = z
  .object({
    name: z.string(),
    value: decimal,
    unit: z.string(),
    low: decimal,
    high: decimal,
  })
  .refine((row) => Number(row.low) < Number(row.high));
export type Observation = z.infer<typeof observation>;
export const results = z.array(observation).parse([
  { name: "Glucose", value: "88", unit: "mg/dL", low: "70", high: "99" },
  {
    name: "Creatinine",
    value: "1.50",
    unit: "mg/dL",
    low: "0.76",
    high: "1.27",
  },
  { name: "BUN", value: "16", unit: "mg/dL", low: "6", high: "24" },
  { name: "Sodium", value: "140", unit: "mmol/L", low: "134", high: "144" },
  { name: "Potassium", value: "4.2", unit: "mmol/L", low: "3.5", high: "5.2" },
  { name: "Chloride", value: "103", unit: "mmol/L", low: "96", high: "106" },
  { name: "Calcium", value: "9.5", unit: "mg/dL", low: "8.7", high: "10.2" },
  { name: "Albumin", value: "4.4", unit: "g/dL", low: "3.8", high: "4.9" },
]);
export function rangeStatus({ value, low, high }: Observation) {
  return Number(value) < Number(low)
    ? "Below range"
    : Number(value) > Number(high)
      ? "Above range"
      : "Within range";
}
export function position({ value, low, high }: Observation) {
  const fraction = (Number(value) - Number(low)) / (Number(high) - Number(low));
  // Limit overflow while keeping outliers beyond the interval ticks.
  return Math.min(1.14, Math.max(-0.14, fraction)) * 100;
}
