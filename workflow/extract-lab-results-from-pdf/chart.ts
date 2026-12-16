/**
 * A graph can show a result of 92 next to a scale from 0 to 100. Only 92 is
 * the result. The scale tells us how to read the graph and says nothing about
 * the lab’s reference range. We look for printed labels and never guess a
 * value from where a dot falls.
 *
 * Some labs print a row of ranges with headings like “Low” and “High”. We
 * call each labeled range a band. The text tells us which bands exist. To
 * find out which one the lab marked, we also look at the page image for the
 * top and bottom edges of a colored box.
 *
 * These are two separate checks. We might be able to quote every range but
 * see no clear box, or see boxes around two ranges. In either case
 * report-results.ts can keep the printed ranges while leaving the highlighted
 * one undecided.
 */

import type { Item, Fields } from "./evidence";
import { underPanel } from "./evidence";

const x = (i: Item) => i.transform[4];
const y = (i: Item) => i.transform[5];
const center = (i: Item) => x(i) + i.width / 2;
const index = (i: Item) => Number(i.id.split(".")[1]);
const leftFirst = (a: Item, b: Item) => x(a) - x(b);
const numeric = /^[<>]?\d+(?:\.\d+)?$/;

// Numbers along the edge of a chart help explain its scale. Keep them apart
// from the patient’s result. We need the picture to see which range has a box
// around it.
export function chartEvidence(
  fragments: Item[],
  fields: Fields,
  panel: string | null,
) {
  const items = fragments.filter((i) => i.bounds);
  // These distances describe the sample charts in original PDF units. Allow
  // up to 6 units of vertical drift for a result beside a label, or less than
  // 5 units between their horizontal centers for a result below it.
  const labels = items.filter(
    (i) =>
      i.text === fields[0] &&
      items.some(
        (v) =>
          v.text === fields[1] &&
          (Math.abs(y(v) - y(i)) <= 6 || Math.abs(center(v) - center(i)) < 5),
      ),
  );
  const matches = [];
  for (const label of labels) {
    if (labels.length > 1 && (!panel || !underPanel(items, label, panel)))
      continue;
    const row = items
      .filter(
        (i) => x(i) > x(label) + label.width && Math.abs(y(i) - y(label)) <= 6,
      )
      .sort(leftFirst);
    const value = row.find((i) => numeric.test(i.text));
    if (!value || value.text !== fields[1]) {
      // A summary cell may place its result directly below its heading.
      // The 8-to-22 gap targets the next printed line. A smaller gap might
      // still be part of the heading. Looking farther could reach another
      // measurement.
      const below = items.filter(
        (i) =>
          Math.abs(center(i) - center(label)) < 5 &&
          y(label) - y(i) > 8 &&
          y(label) - y(i) < 22,
      );
      if (
        below.length === 1 &&
        below[0].text === fields[1] &&
        numeric.test(below[0].text) &&
        fields.slice(2).every((f) => f === null)
      )
        matches.push({
          cells: [[index(label)], [index(below[0])], null, null, null],
          fields,
        });
      continue;
    }
    const base = [[index(label)], [index(value)], null];
    // A printed reference range can start just below the result. Look less
    // than 30 units down and within 2 units of the left edge of the number so
    // we stay in its column.
    const column = items.filter(
      (i) =>
        Math.abs(x(i) - x(value)) < 2 &&
        y(value) > y(i) &&
        y(value) - y(i) < 30,
    );
    // A PDF can store “70 to 99 mg/dL” as one piece of text. Remember which
    // characters give the range and which give the unit so we can cite each
    // separately.
    const ref = column.find((i) => /^Ref\.? Range: /.test(i.text));
    if (ref) {
      const interval = ref.text.replace(/^Ref\.? Range: /, "");
      const split = /^(\d+(?:\.\d+)? to \d+(?:\.\d+)?) (\S+)$/.exec(interval);
      const units = column.filter((i) => y(i) < y(ref));
      const unit = split ? ref : units.length === 1 ? units[0] : null;
      if (!unit) continue;
      const range = split?.[1] ?? interval,
        unitText = split?.[2] ?? unit.text;
      const span = (i: Item, text: string) => ({
        id: i.id,
        start: i.text.lastIndexOf(text),
        end: i.text.lastIndexOf(text) + text.length,
      });
      matches.push({
        cells: [...base, [index(unit)], [index(ref)]],
        fields: [label.text, value.text, null, unitText, range],
        spans: { unit: span(unit, unitText), range: span(ref, range) },
      });
      continue;
    }
    // A unit can be wider than the number it describes. Allow their centers
    // to differ by less than 15 units and look 8 to 30 units above the
    // number. A caption like “0-100” describes the scale instead.
    const above = items
      .filter(
        (i) =>
          Math.abs(center(i) - center(value)) < 15 &&
          y(i) - y(value) > 8 &&
          y(i) - y(value) < 30,
      )
      .sort(leftFirst);
    if (!above.length) continue;
    const caption = above.map((i) => i.text).join("");
    const scale = /^\d+-\d+$/.test(caption);
    const right = row.filter((i) => x(i) > x(value) + value.width);
    const ticks = right.filter((i) => numeric.test(i.text));
    const cells = [...base, scale ? null : above.map(index), null];
    const native = [label.text, value.text, null, scale ? null : caption, null];
    // A row of at least three numbers to the right looks like marks along an
    // axis. With fewer, we need more evidence before calling this a scale.
    if (ticks.length >= 3) {
      matches.push({
        cells,
        fields: native,
        ticks: ticks.map(index),
        scale: scale ? index(above[0]) : null,
      });
      continue;
    }
    // The PDF may split “10 - 20” into three pieces. Join pieces separated
    // by less than 6 units, keeping the ranges in page order. Look for labels
    // like “Very High” above them only if we find at least three ranges.
    const groups: Item[][] = [];
    for (const i of right) {
      const last = groups.at(-1)?.at(-1);
      if (last && x(i) - x(last) - last.width < 6) groups.at(-1)!.push(i);
      else groups.push([i]);
    }
    if (
      groups.length < 3 ||
      !groups.every((g) =>
        /^[<>≥≤]? *[0-9.]+( *- *[0-9.]+)?$/.test(
          g.map((i) => i.text).join(" "),
        ),
      )
    )
      continue;
    const bands = groups.map((group) => {
      const mid = (x(group[0]) + x(group.at(-1)!) + group.at(-1)!.width) / 2;
      // A heading can take up more than one word. Allow each word’s center to
      // sit less than 26 units from the middle of the range, within the same
      // 8-to-30-unit strip above the row.
      const heading = items
        .filter(
          (i) =>
            y(i) - y(value) > 8 &&
            y(i) - y(value) < 30 &&
            Math.abs(center(i) - mid) < 26,
        )
        .sort((a, b) => y(b) - y(a));
      return { label: heading.map(index), interval: group.map(index) };
    });
    if (bands.every((b) => b.label.length))
      matches.push({ cells, fields: native, bands });
  }
  return matches.length === 1 ? matches[0] : null;
}

// Check for the outline itself, independent of its color or clinical meaning.
// Require two long colored edges around exactly one interval on the row.
export function outlinedBand(
  canvas: import("@napi-rs/canvas").Canvas,
  items: Item[],
  bands: { interval: number[] }[],
) {
  const centers = bands.map((b) => {
    const cells = items.filter((i) => b.interval.includes(index(i)));
    const first = cells[0]?.bounds,
      last = cells.at(-1)?.bounds;
    if (!first || !last) throw Error("Missing band coordinates");
    return {
      x: (first.x + last.x + last.width) / 2,
      y: first.y + first.height / 2,
    };
  });
  // From here on we measure the page image in pixels. Use the two closest
  // range centers to estimate how much space we have. Below 30 pixels the
  // boxes are too close for this check. Scan the middle 70% of that gap
  // around each center to avoid the sides of neighboring boxes.
  const step = Math.min(...centers.slice(1).map((c, i) => c.x - centers[i].x));
  if (step < 30 || !Number.isFinite(step)) return null;
  const ctx = canvas.getContext("2d");
  const width = Math.floor(step * 0.7);
  const found = centers.flatMap((c, i) => {
    const x = Math.round(c.x - width / 2),
      y = Math.round(c.y) - 20;
    // Look 20 pixels above the text center and 20 below. Counting the center
    // itself gives 41 rows numbered 0 through 40.
    const pixels = ctx.getImageData(x, y, width, 41).data;
    const edges: number[] = [];
    for (let row = 0; row < 41; row++) {
      let count = 0;
      for (let col = 0; col < width; col++) {
        // Each pixel has four numbers in order — red, green, blue and
        // opacity. Gray text has similar amounts of each color. A difference
        // over 60 on the 0–255 scale picks out stronger colors without
        // requiring a specific hue.
        const k = (row * width + col) * 4;
        const r = pixels[k],
          g = pixels[k + 1],
          b = pixels[k + 2];
        if (Math.max(r, g, b) - Math.min(r, g, b) > 60) count++;
      }
      // A few colored letters should not look like a border. Require color
      // across at least 90% of this horizontal strip.
      if (count >= width * 0.9) edges.push(row);
    }
    // The center is row 20. Skip rows 16 through 24 where the printed number
    // could interfere. Look for a border above that space and another below
    // it.
    if (!edges.some((n) => n < 16) || !edges.some((n) => n > 24)) return [];
    return [
      { index: i, x, width, top: y + edges[0], bottom: y + edges.at(-1)! },
    ];
  });
  return found.length === 1 ? found[0] : null;
}
