/**
 * Check one test at a time. For a row like “Glucose 105 H mg/dL 70–99”, we
 * need to account for five things in order — the name, value, high or low
 * flag, unit and reference range. Each gets its own link to the PDF.
 *
 * A reader might find the glucose value but leave the flag blank. If we find
 * the matching row and the flag column really is empty, we can say the flag
 * is missing. If we cannot locate the row, we cannot make that same claim.
 * Each part of the result carries its own status to preserve that difference.
 *
 * This file also tells reconcile.ts whether the layout looks like a summary.
 * That is a clue to check earlier pages for a repeated measurement. A chart
 * by itself does not tell us whether the lab performed a new test.
 */

import type { LabResult, ReportedField } from "../../types/lab-report";
import type { LayoutCoverage } from "../../types/pdf-page-extraction";
import { chartEvidence, outlinedBand } from "./chart";
import { type Citations, failed, missing } from "./citations";
import { resolveEvidence, type Fields, type Item } from "./evidence";
import type { Page } from "./group-pages";

export function reportResult(
  p: Page,
  r: LayoutCoverage["results"][number],
  id: string,
  header: Item[],
  e: Citations,
) {
  const fields: Fields = [r.name, r.value, r.flag, r.unit, r.range];
  const panel = r.panel?.replace(/[①②③]+$/, "").trim() ?? null;
  const table = resolveEvidence(p.fragments, fields, header, panel);
  const graph = table ? null : chartEvidence(p.fragments, fields, panel);
  const source = table ?? graph;
  // An empty cell in a matched table supports “missing”. Without a matched
  // row, the extractor cannot tell whether the laboratory omitted the field.
  function cell(i: number): ReportedField {
    const candidate = fields[i];
    const indices = source?.cells[i];
    if (!indices)
      return candidate
        ? e.cite(p, candidate, [], false)
        : table
          ? missing
          : failed;
    const items = e.at(p, indices);
    const native = source?.fields[i] ?? null;
    const span =
      graph && "spans" in graph
        ? i === 3
          ? graph.spans?.unit
          : i === 4
            ? graph.spans?.range
            : null
        : null;
    // Use the spelling printed in the PDF. If the chart unit differs from
    // what the reader saw, keep that uncertainty visible.
    return e.cite(
      p,
      native,
      items,
      !!table || native === candidate,
      span ? { start: span.start, end: span.end } : undefined,
    );
  }
  // Positions start at zero. For glucose in sample 322000, cell(1) points to
  // “70” and cell(4) points to “70-99”. Each gets a separate citation even
  // though both start with the same number.
  const observation: LabResult = {
    id,
    role: "current",
    name: cell(0),
    value: cell(1),
    flag: cell(2),
    unit: cell(3),
    referenceRange: cell(4),
  };
  if (r.iconMeaning)
    observation.iconMeaning = e.cite(p, r.iconMeaning, [], false);
  if (graph && ("ticks" in graph || "bands" in graph)) {
    const ticks = "ticks" in graph ? (graph.ticks ?? []) : [];
    const bands = "bands" in graph ? (graph.bands ?? []) : [];
    const scale = "scale" in graph ? (graph.scale ?? null) : null;
    const read = (ids: number[], candidate?: string) => {
      const items = e.at(p, ids);
      const text = items.map((i) => i.text).join(" ");
      return e.cite(
        p,
        text,
        items,
        candidate === undefined || text === candidate,
      );
    };
    // The reader and the box drawn on the chart must point to the same range.
    // Calculating where the number falls cannot tell us what the lab actually
    // highlighted.
    const outline = bands.length
      ? outlinedBand(p.canvas, p.fragments, bands)
      : null;
    const selected = r.bands.flatMap((b, i) => (b.highlighted ? [i] : []));
    observation.chart = {
      scale:
        scale !== null
          ? read([scale], r.scale ?? "")
          : r.scale
            ? e.cite(p, r.scale, [], false)
            : missing,
      ticks: ticks.map((i) => read([i])),
      bands: bands.map((b, i) => ({
        label: read(b.label, r.bands[i]?.label ?? ""),
        interval: read(b.interval, r.bands[i]?.interval ?? ""),
      })),
      highlightedInterval: failed,
    };
    if (outline && selected.length === 1 && selected[0] === outline.index) {
      observation.chart.highlightedInterval =
        observation.chart.bands[outline.index].interval;
    }
  }
  return {
    observation,
    summary:
      !!table?.stacked || !!observation.chart || /^CURRENT /i.test(r.name),
  };
}
