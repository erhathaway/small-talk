/**
 * Compare three independent readings of the same page. We call each reading a
 * slot. If two readers see “105” and one sees “106”, we keep “105” for
 * checking and record the disagreement.
 *
 * We compare the test name, value, unit and range separately. Even if all
 * three readers agree, they could have picked the wrong column.
 *
 * Think of three copies of the same form. One reader may skip the second
 * line, so lining up the forms by row number could compare glucose with a
 * different test. We look at the test names and, when a name repeats, the
 * panel it appears under. A panel is a group of tests listed together.
 *
 * We keep a record of the votes even when we cannot fill in the whole row.
 * That lets a developer tell the difference between two readers disagreeing
 * about a value and a third reader never seeing the row. For longer notes,
 * reconcile.ts can also look for shared passages inside differently grouped
 * paragraphs.
 */

import {
  layoutCoverage,
  type LayoutCoverage,
} from "../../types/pdf-page-extraction";
import {
  labReportExtractionSchema,
  labReportConsensusSchema,
} from "../../types/extraction";
import { comparisonName, separateSubtitle, type Item } from "./evidence";

type Row = LayoutCoverage["results"][number];
// If a reader skipped the row, it gets no vote on the unit. If it read the
// row and answered null for the unit, that counts as a vote for a blank unit.
export function vote<T>(values: (T | undefined)[]) {
  const groups = new Map<string, number[]>();
  values.forEach((value, i) => {
    if (value === undefined) return;
    const key = JSON.stringify(value);
    const slots = groups.get(key) ?? [];
    slots.push(i + 1);
    groups.set(key, slots);
  });
  // Two of our three independent readers are enough for a majority. Two
  // different answers cannot both reach that threshold with only three
  // readers. Revisit this rule if we ever change the number of slots.
  const supporters = [...groups.values()].find((g) => g.length >= 2) ?? [];
  return {
    supporters,
    value: supporters.length ? values[supporters[0] - 1] : undefined,
  };
}

function panelKey(r: Row) {
  return r.panel?.replace(/[①②③]+$/, "").trim() || null;
}

// A reader can list glucose twice. Keep both copies, but count that reader
// only once toward agreement on either copy.
function occurrences<T>(lists: T[][]) {
  const items = new Map<string, { item: T; slots: number[] }>();
  lists.forEach((list, i) => {
    const counts = new Map<string, number>();
    for (const item of list) {
      const key = JSON.stringify(item);
      const n = counts.get(key) ?? 0;
      counts.set(key, n + 1);
      const id = key + ":" + n;
      const entry = items.get(id) ?? { item, slots: [] };
      entry.slots.push(i + 1);
      items.set(id, entry);
    }
  });
  return [...items.values()];
}

// Check that all three answers came from separate requests for the same page
// of the same PDF. The same AI model can answer all three requests.
export function pageConsensus(
  responses: unknown[],
  sha256: string,
  page: number,
  items: Item[],
) {
  const slots = responses.map((r) => labReportExtractionSchema.parse(r));
  if (
    slots.length !== 3 ||
    new Set(slots.map((s) => s.responseId)).size !== 3 ||
    slots.some(
      (s, i) =>
        s.slot !== i + 1 ||
        s.sha256 !== sha256 ||
        s.page !== page ||
        s.pages.length !== 1,
    )
  )
    throw Error("Expected three independent layout responses for page " + page);
  const outputs = slots.map((s) => s.output);
  const votes: {
    row: string;
    field: string;
    values: unknown[];
    supporters: number[];
    abstained: number[];
  }[] = [];
  // Keep the original answers alongside the vote. If the result looks
  // surprising, a developer can see which reader disagreed and which readers
  // skipped that part entirely.
  function choose<T>(row: string, field: string, values: (T | undefined)[]) {
    const { value, supporters } = vote(values);
    votes.push({
      row,
      field,
      values: values.map((v) => v ?? null),
      supporters,
      abstained: values.flatMap((v, i) => (v === undefined ? [i + 1] : [])),
    });
    if (!supporters.length) issues.push("No majority for " + row + " " + field);
    return value;
  }
  const issues = [...new Set(outputs.flatMap((o) => o.issues))];
  const metadata = (key: "dob" | "collected" | "reported" | "specimen") =>
    choose(
      "page",
      key,
      outputs.map((o) => o[key]),
    ) ?? null;
  const specimen = metadata("specimen"),
    dob = metadata("dob"),
    collected = metadata("collected"),
    reported = metadata("reported");
  const rows = outputs.map((o) =>
    o.results.map((r) => ({
      ...r,
      name: separateSubtitle(items, r.name, r.value)?.name ?? r.name,
    })),
  );
  // One reader might skip a line, shifting every answer below it. Match by
  // test name. If a name appears twice, also check the section heading.
  const repeated = new Set<string>();
  for (const list of rows) {
    const seen = new Set<string>();
    for (const r of list) {
      const name = comparisonName(r.name);
      if (seen.has(name)) repeated.add(name);
      seen.add(name);
    }
  }
  const groups = new Map<string, Row[][]>();
  for (const [i, list] of rows.entries()) {
    for (const r of list) {
      const name = comparisonName(r.name);
      const key = JSON.stringify([
        name,
        repeated.has(name) ? panelKey(r) : null,
      ]);
      const group = groups.get(key) ?? [[], [], []];
      group[i].push(r);
      groups.set(key, group);
    }
  }
  // First ask whether the row exists. If a reader found two possible rows, we
  // cannot use its vote to choose between them. Keep a row only if we can
  // settle every required part of it.
  const results: Row[] = [];
  for (const [key, group] of groups) {
    const candidates = group.map((g) => (g.length === 1 ? g[0] : undefined));
    const present = choose(
      key,
      "present",
      group.map((g) =>
        g.length === 1 ? true : g.length === 0 ? false : undefined,
      ),
    );
    const first = candidates.find(Boolean);
    if (
      !present ||
      !first ||
      (repeated.has(comparisonName(first.name)) && !panelKey(first))
    ) {
      issues.push("Unmatched occurrence " + key);
      continue;
    }
    const row: Partial<Row> = {};
    for (const field of Object.keys(first) as (keyof Row)[]) {
      const value = choose(
        key,
        field,
        candidates.map((r) => r?.[field]),
      );
      if (value !== undefined) Object.assign(row, { [field]: value });
    }
    // Two readers might agree on “70” while all three give different units.
    // If a required part is still undecided, record a problem instead of
    // filling the gap with the first answer.
    const parsed = layoutCoverage.shape.results.element.safeParse(row);
    if (parsed.success) results.push(parsed.data);
    else issues.push("No complete majority for " + key);
  }
  const history = occurrences(outputs.map((o) => o.history));
  const notes = occurrences(outputs.map((o) => o.notes));
  // Keep every version of a note for review. Two readers must agree on the
  // whole note for it to appear here. Later, reconcile.ts can still find
  // shared sentences in notes split into different paragraphs.
  const output = layoutCoverage.parse({
    specimen,
    dob,
    collected,
    reported,
    results,
    history: history.filter((h) => h.slots.length >= 2).map((h) => h.item),
    notes: notes.filter((n) => n.slots.length >= 2).map((n) => n.item),
    issues,
  });
  const sources = slots.map(
    ({ model, slot, responseId, costUsd, elapsedMs }) => ({
      model,
      slot,
      responseId,
      costUsd,
      elapsedMs,
    }),
  );
  return labReportConsensusSchema.parse({
    context: "layout",
    sha256,
    page,
    sources,
    output,
    votes,
    history,
    notes,
  });
}
