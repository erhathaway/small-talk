/**
 * Find the exact spot on the page that supports a result. Suppose a row says
 * “Glucose 105 98 mg/dL”. We need the column headings to tell whether 105 or
 * 98 is the current result. Finding both numbers on the page is only a start.
 *
 * PDF.js gives us small pieces of text and their positions. We use those
 * positions to put the row back together, then keep the numbers that identify
 * each piece so we can point back to it.
 *
 * For example, the glucose row on page 1 of sample 322000 contains “70” under
 * RESULT and “70-99” under REFERENCE INTERVAL. The number 70 appears in both
 * places. The positions let us point to the measured value and the range
 * separately, even though the flag column between the result and the unit is
 * blank.
 *
 * If two rows still fit, we leave the choice open. report-results.ts can also
 * check whether the lab printed the measurement in a chart. A failed search
 * here alone cannot tell us that the lab left a result out.
 */

import type { inspectPage } from "./page";

export type Item = Awaited<ReturnType<typeof inspectPage>>["fragments"][number];
export type Fields = [
  string,
  string | null,
  string | null,
  string | null,
  string | null,
];

const x = (item: Item) => item.transform[4];
const y = (item: Item) => item.transform[5];
const center = (item: Item) => x(item) + item.width / 2;
const ids = (items: Item[]) =>
  items.length ? items.map((i) => Number(i.id.split(".")[1])) : null;
const text = (items: Item[]) =>
  items.length ? items.map((i) => i.text).join(" ") : null;

// Use the headings to tell where each column starts. Skip the “Previous
// Result” column and lab codes so they cannot slip into today’s result.
function tableCells(items: Item[], anchor: Item, previousHeader: Item[]) {
  // The closest header above the row owns its column layout. An empty
  // current result must never be filled from the previous-result column.
  const result =
    items
      .filter(
        (i) =>
          /^(current )?result( and flag)?$/i.test(i.text) && y(i) > y(anchor),
      )
      .sort((a, b) => y(a) - y(b))[0] ?? previousHeader[0];
  if (!result) return null;
  // Two pieces count as being on the same line when their heights differ by
  // less than 2 PDF units. An exact match would lose slightly raised letters.
  // Too much leeway could mix two rows.
  const headings =
    result === previousHeader[0]
      ? previousHeader
      : items.filter((i) => Math.abs(y(i) - y(result)) < 2);
  const units = headings.find((i) => /^units?$/i.test(i.text));
  const range = headings.find((i) => /^reference( interval)?$/i.test(i.text));
  const flag = headings.find((i) => /^flag$/i.test(i.text));
  const previous = headings.find((i) => /^previous result/i.test(i.text));
  const lab = headings.find((i) => /^lab$/i.test(i.text));
  if (!units || !range || (!flag && !previous)) return null;
  const nameEnd = x(result) - result.height;
  const flagStart = flag ? (center(result) + center(flag)) / 2 : center(result);
  const unitStart = previous
    ? (center(previous) + center(units)) / 2
    : (center(flag!) + center(units)) / 2;
  const rangeStart = (center(units) + center(range)) / 2;
  // In sample 322000 the row reads “Glucose 70 mg/dL 70-99”. Keep five spaces
  // even though we see four entries. The empty third space is the flag.
  // Closing that gap would turn mg/dL into a flag.
  const cells: Item[][] = [[], [], [], [], []];
  const line = items
    .filter((i) => Math.abs(y(i) - y(anchor)) < 2)
    .sort((a, b) => x(a) - x(b));
  for (const item of line) {
    // Imagine drawing vertical lines between the headings. The middle of each
    // printed word tells us which side of a line it falls on.
    const mid = center(item);
    if (lab && mid >= x(lab)) continue;
    if (previous && mid >= x(previous) - previous.height && mid < unitStart)
      continue;
    const column =
      mid < nameEnd
        ? 0
        : mid < flagStart
          ? 1
          : mid < unitStart
            ? 2
            : mid < rangeStart
              ? 3
              : 4;
    cells[column]!.push(item);
  }
  return cells;
}

// Some charts place the unit above a boxed result and the interval below.
// Reject multiple candidate stacks and never infer flags from colors.
function stackedCells(items: Item[], name: Item, fields: Fields) {
  if (fields[2] !== null || !fields[3] || !fields[4]) return null;
  const row = items
    .filter((i) => x(i) > x(name) && Math.abs(y(i) - y(name)) < name.height / 3)
    .sort((a, b) => x(a) - x(b));
  const value = row[0];
  if (!value || value.text !== fields[1]) return null;
  // Use the height of the printed number as a ruler so this works at
  // different font sizes. Look less than four text heights to either side and
  // three above or below. Leave one text height clear around the number to
  // avoid picking up words from its own line.
  const nearby = items.filter(
    (i) =>
      Math.abs(center(i) - center(value)) < value.height * 4 &&
      Math.abs(y(i) - y(value)) < value.height * 3,
  );
  const above = nearby.filter((i) => y(i) > y(value) + value.height);
  const below = nearby
    .filter((i) => y(i) < y(value) - value.height)
    .sort((a, b) => x(a) - x(b));
  if (
    above.length !== 1 ||
    Math.abs(center(above[0]!) - center(value)) > value.height
  )
    return null;
  return [[name], [value], [], above, below];
}

// The PDF can use a minus sign as a dash in a name or range. We can match
// “70−99” to “70-99”, but changing “−2” to “2” would change the result.
export function comparisonName(name: string) {
  return name.replace(/(?<=[a-z0-9])−(?=[a-z])/gi, "-");
}
function comparisonRange(range: string | null) {
  // Permit separator spacing only in a complete pair of unsigned endpoints.
  return (
    range?.replace(/^(\d+(?:\.\d+)?) *[-−] *(\d+(?:\.\d+)?)$/, "$1-$2") ?? null
  );
}

// Look for the values beside or below the test name. If two places still fit
// the entire row, leave it unresolved instead of citing the first one.
export function resolveEvidence(
  fragments: Item[],
  fields: Fields,
  previousHeader: Item[] = [],
  panel: string | null = null,
) {
  if (!fields[1]) return null;
  const items = fragments.filter((i) => i.bounds);
  const matches = [];
  for (const anchor of items) {
    if (!comparisonName(fields[0]).startsWith(comparisonName(anchor.text)))
      continue;
    const line = tableCells(items, anchor, previousHeader);
    const cells = line ?? stackedCells(items, anchor, fields);
    if (!cells || cells[0]?.[0] !== anchor) continue;
    const native = cells.map(text);
    if (!native[0] || comparisonName(native[0]) !== comparisonName(fields[0]))
      continue;
    if (
      native[1] !== fields[1] ||
      native[2] !== fields[2] ||
      native[3] !== fields[3]
    )
      continue;
    if (comparisonRange(native[4] ?? null) !== comparisonRange(fields[4]))
      continue;
    // A repeated label needs a section heading between it and the preceding occurrence.
    const labels = items.filter(
      (i) =>
        i.text === anchor.text &&
        items.some((v) => v.text === fields[1] && Math.abs(y(v) - y(i)) < 2),
    );
    if (labels.length > 1 && panel && !underPanel(items, anchor, panel))
      continue;
    matches.push({
      stacked: !line,
      cells: cells.map(ids),
      fields: native,
      method: native.every((v, i) => v === fields[i])
        ? "exact"
        : "source_separator",
    });
  }
  // Zero matches means we could not find this row. Two matches means we found
  // it twice and cannot pick a trustworthy location.
  return matches.length === 1 ? matches[0]! : null;
}

// A chart can print a method below the main label. Preserve its source
// separately, and leave inline parentheticals and ambiguous layouts intact.
export function separateSubtitle(items: Item[], name: string, value: string) {
  const parts = /^(.+?) (\([^)]+\))$/.exec(name);
  if (!parts || items.some((i) => i.text === name)) return null;
  const matches = [];
  for (const label of items.filter((i) => i.text === parts[1] && i.bounds)) {
    // A subtitle should start at nearly the same left edge and sit about one
    // line below the label. Half to one and a half text heights allows for
    // spacing while excluding words printed beside the label.
    const below = items.filter(
      (i) =>
        i.text === parts[2] &&
        i.bounds &&
        Math.abs(x(i) - x(label)) < 2 &&
        y(label) - y(i) > label.height / 2 &&
        y(label) - y(i) < label.height * 1.5,
    );
    const right = items
      .filter(
        (i) =>
          i.bounds &&
          x(i) > x(label) &&
          Math.abs(y(i) - y(label)) < label.height / 3,
      )
      .sort((a, b) => x(a) - x(b));
    if (below.length === 1 && right[0]?.text === value)
      matches.push({
        name: label.text,
        subtitle: below[0]!.text,
        sources: [label.id, below[0]!.id, right[0].id],
      });
  }
  return matches.length === 1 ? matches[0] : null;
}

// For a repeated test name, look for a heading between the two copies. A
// heading above both does not tell us which copy we found.
export function underPanel(items: Item[], anchor: Item, panel: string) {
  const prior = items.filter((i) => i.text === anchor.text && y(i) > y(anchor));
  const above = items
    .filter(
      (i) =>
        y(i) > y(anchor) &&
        y(i) < Math.min(...prior.map(y)) &&
        Math.abs(x(i) - x(anchor)) < 2,
    )
    .sort((a, b) => y(b) - y(a));
  return above.some(
    (i, index) =>
      i.text === panel || i.text + " " + above[index + 1]?.text === panel,
  );
}

// A table can carry onto the next page without repeating the headings. Reuse
// their positions only when the specimen ID and title match and the new page
// says the table continues. All values must come from the new page.
export function continuationHeader(previous: Item[], current: Item[]) {
  const specimen = (items: Item[]) =>
    items
      .filter((i) => /^Specimen ID:$/i.test(i.text))
      .flatMap((label) =>
        items
          .filter((i) => Math.abs(y(i) - y(label)) < 1 && x(i) > x(label))
          .sort((a, b) => x(a) - x(b))
          .slice(0, 1),
      );
  const before = specimen(previous),
    after = specimen(current);
  if (
    before.length !== 1 ||
    after.length !== 1 ||
    before[0].text !== after[0].text
  )
    return [];
  const titles = current.filter((i) => i.text.endsWith(" (Cont.)"));
  if (titles.length !== 1) return [];
  const prior = previous.filter(
    (i) =>
      i.text === titles[0].text.slice(0, -8) &&
      Math.abs(x(i) - x(titles[0])) < 2,
  );
  if (prior.length !== 1) return [];
  const headers = previous.filter(
    (i) => /^current result and flag$/i.test(i.text) && y(i) < y(prior[0]),
  );
  if (headers.length !== 1) return [];
  return [
    headers[0],
    ...previous.filter(
      (i) => i !== headers[0] && Math.abs(y(i) - y(headers[0])) < 2,
    ),
  ];
}

export function sourceSeparators(text: string) {
  // Only restore a native separator inside a word, a page span or
  // between unsigned endpoints. Never fold a leading sign.
  return text.replace(/(?<=[a-z0-9])−(?=[a-z0-9])|(?<=\d )−(?= \d)/gi, "-");
}
