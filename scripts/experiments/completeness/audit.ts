/**
 * Check results, notes and charts against examples we reviewed by hand. Score
 * the words the AI copied separately from where it found them. Two rows can
 * contain the same number.
 *
 * The offline completeness scorer uses this file to answer separate questions
 * about a page. Does a note contain the reviewed passage? Does a result point
 * to the right row? Did the reader distinguish a chart’s scale from the
 * patient’s result?
 *
 * The original table examples are checked by inputs/score.ts. Here we also
 * check the additional rows, including charts where verifying a highlighted
 * range requires looking at the picture as well as the text.
 */

import type {
  PageCoverage,
  LayoutCoverage,
} from "../../../types/pdf-page-extraction";
import { tableIcons } from "../../../fixtures/labcorp/icons";
import additional from "../../../fixtures/labcorp/expected/additional-rows.json";
import { passages } from "../../../fixtures/labcorp/passages";
import {
  comparisonName,
  sourceSeparators,
  resolveEvidence,
  type Fields,
  type Item,
} from "../../../workflow/extract-lab-results-from-pdf/evidence";
import {
  chartEvidence,
  outlinedBand,
} from "../../../workflow/extract-lab-results-from-pdf/chart";

const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

// Compare passage text independently of the boundaries the model chose for its
// notes. Track exact spelling separately from permitted separator differences.
export function auditPassages(
  id: string,
  page: number,
  items: Item[],
  notes: PageCoverage["notes"],
) {
  const texts = notes.map((n) => normalize([n.heading, n.text].join(" ")));
  return (passages[id + ":" + page] ?? []).map(([start, end]) => {
    // A reviewed passage starts and ends at specific numbered pieces of PDF
    // text. Check both ends before reading the words between them. A missing
    // end could make a shortened quote look complete.
    const source = items.filter((i) => {
      const n = Number(i.id.split(".")[1]);
      return n >= start && n <= end;
    });
    if (
      source[0]?.id !== page + "." + start ||
      source.at(-1)?.id !== page + "." + end
    )
      throw Error("Missing passage boundary " + id + " " + page + "." + start);
    const text = normalize(source.map((i) => i.text).join(" "));
    // A passage ending in a number must not match a longer decimal.
    const matches = texts.flatMap((note, i) =>
      (" " + note + " ").includes(" " + text + " ") ? [i] : [],
    );
    const separators = sourceSeparators(text);
    const alternate =
      separators === text
        ? []
        : texts.flatMap((note, i) =>
            (" " + note + " ").includes(" " + separators + " ") ? [i] : [],
          );
    return {
      start,
      end,
      text,
      matches,
      alternate,
      exact: matches.length === 1,
      verified: matches.length + alternate.length === 1,
    };
  });
}

// Match additional printed occurrences against the reviewed inventory. A
// repeated name can refer to different panels on the same page.
export function auditRows(
  id: string,
  page: number,
  items: Item[],
  results: PageCoverage["results"],
  header: Item[],
  canvas?: Parameters<typeof outlinedBand>[0],
  layout: ReturnType<typeof auditLayout> = [],
) {
  // Resolve first. The reviewed IDs are used solely to grade the result.
  const candidates = results.map((row) => {
    const fields: Fields = [row.name, row.value, row.flag, row.unit, row.range];
    const panel = row.panel?.replace(/[①②③]+$/, "").trim() ?? null;
    const source =
      resolveEvidence(items, fields, header, panel) ??
      chartEvidence(items, fields, panel);
    return { panel, fields, source };
  });
  const read = (ids: number[]) =>
    ids.map((n) => items.find((i) => i.id === page + "." + n)?.text).join(" ");
  return additional
    .filter((r) => r.id === id && r.page === page)
    .map((r) => {
      const matches = candidates.filter(
        (c) =>
          comparisonName(c.fields[0]) === comparisonName(r.name) &&
          (!r.panel || r.panel === c.panel),
      );
      const row = matches.length === 1 ? matches[0] : null;
      const expected = [r.name, r.value, r.flag, r.unit, r.range];
      const source = row?.source;
      const cells = equal(source?.cells, r.cells);
      const native = equal(source?.fields, expected);
      const chart = source && "ticks" in source ? source : null;
      const bands = source && "bands" in source ? source.bands : null;
      const outline =
        canvas && bands ? outlinedBand(canvas, items, bands) : null;
      const axis = r.ticks
        ? equal(chart?.ticks, r.ticks) &&
          read(r.ticks) === r.tickText &&
          (chart?.scale ?? null) === (r.scale ?? null) &&
          (!r.scale || read([r.scale]) === r.scaleText)
        : null;
      const categories = r.bands
        ? equal(
            bands,
            r.bands.map(({ label, interval }) => ({ label, interval })),
          ) &&
          r.bands.every(
            (b) => read(b.label) + " " + read(b.interval) === b.text,
          )
        : null;
      // Avoid treating the model's choice of one interval as evidence of a visual highlight.
      const exact = equal(row?.fields, expected);
      const visualMatch = layout.filter(
        (entry) => entry.name === r.name && entry.matched,
      );
      // A band is one labeled range on a chart. Check the printed labels, the
      // box drawn around the range and the reader’s answer together. A row
      // with a separate symbol still needs its own visual check.
      const confirmedBands =
        categories === true &&
        outline?.index === r.highlight &&
        visualMatch.length === 1;
      const verified =
        !!source &&
        cells &&
        native &&
        (exact || "method" in source) &&
        axis !== false &&
        (categories === null || confirmedBands) &&
        !r.icon;
      return {
        name: r.name,
        panel: r.panel,
        visual: r.icon ?? r.highlight,
        expected,
        actual: row?.fields,
        source,
        cells,
        native,
        axis,
        categories,
        outline,
        exact,
        verified,
        matches: matches.length,
      };
    });
}

// Visual agreement with a reviewed fixture is a separate metric. A model
// matching the expected legend or highlight cannot verify its own reading.
export function auditLayout(
  id: string,
  page: number,
  items: Item[],
  results: LayoutCoverage["results"],
) {
  const read = (ids: number[]) =>
    ids.map((n) => items.find((i) => i.id === page + "." + n)?.text).join(" ");
  const rows = additional.filter((r) => r.id === id && r.page === page);
  return results.map((result) => {
    const { name, panel, scale, iconMeaning, bands } = result;
    const candidates = rows.filter((r) => r.name === name);
    const r =
      candidates.length > 1
        ? candidates.find(
            (r) => r.panel === panel?.replace(/[①②③]+$/, "").trim(),
          )
        : candidates[0];
    const icon = tableIcons[id + ":" + page]?.[name];
    const expected = {
      scale: r?.scaleText ?? null,
      iconMeaning: icon ? read([icon[1]]) : (r?.icon?.meaning ?? null),
      bands:
        r?.bands?.map((b, i) => ({
          label: read(b.label),
          interval: read(b.interval),
          highlighted: i === r.highlight,
        })) ?? [],
    };
    const actual = { scale, iconMeaning, bands };
    return {
      name,
      panel,
      expected,
      actual,
      legend: icon
        ? { bounds: [30, icon[0] - 7, 14, 14], item: icon[1] }
        : r?.icon,
      matched: (!candidates.length || !!r) && equal(expected, actual),
    };
  });
}

// Grade each reviewed passage against each response independently. Exact
// note boundaries vary, even when the source passage is intact in every call.
export function passageSupport(
  id: string,
  page: number,
  items: Item[],
  slots: PageCoverage["notes"][],
) {
  const checks = slots.map((notes) => auditPassages(id, page, items, notes));
  return checks[0].map(({ start, end }, i) => ({
    start,
    end,
    exact: checks.flatMap((c, j) => (c[i].exact ? [j + 1] : [])),
    verified: checks.flatMap((c, j) => (c[i].verified ? [j + 1] : [])),
  }));
}
