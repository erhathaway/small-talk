/**
 * The example uses two copies of “mg/dL” on page 1 of sample 322000. Piece
 * 112 belongs to glucose. Piece 121 belongs to the next row. Both look
 * correct if we read the unit alone.
 *
 * These offline tests check that the scorer catches the wrong citation and
 * distinguishes a made-up location from a missing or repeated result.
 */

import { expect, test } from "bun:test";
import { score } from "./score";
import { referenced } from "./pdf-experiment";

const fragments = ["Glucose", "70", "mg/dL", "70-99", "mg/dL"].map(
  (text, i) => ({ id: "1." + [108, 110, 112, 114, 121][i], text }),
);
const row = {
  name: [108],
  value: [110],
  flag: null,
  unit: [112],
  range: [114],
  panel: null,
  history: [],
  comments: [],
};
function check(observations: (typeof row)[]) {
  return score(
    "322000-comprehensive-metabolic-panel.pdf",
    1,
    fragments,
    referenced.parse({ observations, other: [], issues: [] }),
    true,
  );
}

test("the same unit in another row is an incorrect citation", () => {
  expect(check([row]).checks[0]?.cells).toBe(true);
  expect(check([{ ...row, unit: [121] }]).checks[0]).toMatchObject({
    status: "exact",
    cells: false,
  });
});
test("reports fabricated IDs, omissions and duplicate rows separately", () => {
  // There is no piece 999 in our small example. The scorer should show which
  // location was invented as well as marking the answer wrong.
  const result = check([{ ...row, value: [999] }]);
  expect(result.invalidIds).toEqual([999]);
  expect(result.checks[0]?.status).toBe("mismatch");
  expect(check([]).checks[0]?.status).toBe("missing");
  expect(check([row, row]).checks[0]?.status).toBe("duplicate");
});
