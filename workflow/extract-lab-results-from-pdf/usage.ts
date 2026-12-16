/**
 * The Gateway meters a reading of a physical page. We know which report
 * owns that page only after assembly. Keep the two figures independent so
 * a missing price never hides a known token count or becomes a free call.
 */
import { z } from "zod";
import type { Usage } from "../../types/extraction-run";

const response = z.object({
  usage: z.object({ totalTokens: z.int().nonnegative() }).nullish().catch(null),
  costUsd: z
    .union([z.number(), z.string().trim().min(1)])
    .pipe(z.coerce.number<string | number>().nonnegative())
    .nullable()
    .catch(null),
});

export function readingUsage(raw: unknown): Usage {
  const reading = response.safeParse(raw).data;
  return {
    tokens: reading?.usage?.totalTokens ?? null,
    cost: reading?.costUsd ?? null,
  };
}

function sum(readings: Usage[]): Usage {
  function total(key: keyof Usage) {
    if (!readings.length) return null;
    let n = 0;
    for (const reading of readings) {
      const value = reading?.[key];
      if (value == null) return null;
      n += value;
    }
    return n;
  }
  return { tokens: total("tokens"), cost: total("cost") };
}

export function summarizeUsage(
  pages: Usage[][],
  groups: { reportId: string; pages: number[]; reason?: string }[],
) {
  // Count each saved reading once, including unassigned pages in the PDF
  // total. Several results may cite the same reading.
  const totals = pages.map(sum);
  return {
    total: sum(totals),
    reports: Object.fromEntries(
      groups
        .filter((group) => !group.reason)
        .map((group) => [
          group.reportId,
          sum(group.pages.map((page) => totals[page - 1])),
        ]),
    ),
  };
}
