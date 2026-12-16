/**
 * When we show the AI the same page three times, does it pick the same
 * answers from the same places? This experiment checks agreement. The full
 * workflow uses page-consensus.ts to decide what to keep when readers
 * disagree.
 *
 * A slot is one numbered attempt to read a page. This experiment asks a
 * stricter question than a majority vote. A row earns “matched” only if all
 * three attempts resolve to the same fields and the same supporting pieces of
 * text. The three can still agree on a mistake.
 *
 * score-pdf-inputs.ts saves this comparison alongside the separate checks
 * against the answer key. These calculations make no AI calls.
 */

import { comparisonName } from "../../../workflow/extract-lab-results-from-pdf/evidence";
import type { score } from "./score";

type Slot = Pick<ReturnType<typeof score>, "candidates"> & {
  page: number;
  slot: number;
  responseId: string;
  textHash: string;
};

// This trial covers one physical page. Repeated names require specimen and
// panel matching before they can participate in a document-wide vote.
export function compareSlots(slots: Slot[]) {
  if (
    slots.length !== 3 ||
    new Set(slots.map((s) => s.slot)).size !== 3 ||
    new Set(slots.map((s) => s.responseId)).size !== 3 ||
    slots.some(
      (s) =>
        !s.responseId ||
        s.textHash !== slots[0]?.textHash ||
        s.page !== slots[0]?.page,
    )
  ) {
    throw Error("Expected three distinct responses for the same indexed page");
  }
  const names = new Set(
    slots.flatMap((s) =>
      s.candidates.map((c) => comparisonName(c.actual[0] ?? "")),
    ),
  );
  return [...names].map((name) => {
    const groups = slots.map((s) =>
      s.candidates.filter((c) => comparisonName(c.actual[0] ?? "") === name),
    );
    if (groups.some((g) => g.length !== 1))
      return {
        name,
        status: "unresolved",
        counts: groups.map((g) => g.length),
      };
    const rows = groups.map((g) => g[0]!);
    // For each part of a row, one distinct answer means all three agreed. Two
    // answers mean a two-to-one split. Three different answers leave no
    // majority.
    const votes = ["name", "value", "flag", "unit", "range"].map((field, i) => {
      const values = rows.map((r) => r.actual[i]);
      const distinct = new Set(values).size;
      return {
        field,
        values,
        agreement:
          distinct === 1 ? "unanimous" : distinct === 2 ? "split" : "none",
      };
    });
    const first = rows[0]!;
    // Two readers might type slightly different dashes yet point to the same
    // printed range. Compare the text recovered from the page and the exact
    // locations before counting a match.
    const supported =
      first.evidence &&
      rows.every(
        (r) =>
          JSON.stringify(r.evidence) === JSON.stringify(first.evidence) &&
          JSON.stringify(r.resolved) === JSON.stringify(first.resolved),
      );
    return {
      name,
      votes,
      status: supported ? "matched" : "unresolved",
      fields: supported ? first.resolved : null,
      cells: supported ? first.evidence : null,
    };
  });
}
