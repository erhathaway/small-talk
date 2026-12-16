import type { VisualTarget } from "../../types/pdf-visual-review";

// Freeze the disputed scope so the same five pages can be replayed from a clone.
export const trial: Record<string, Record<number, VisualTarget[]>> = {
  "123638": {},
  "322000": { 6: [{ name: "POTASSIUM", field: "iconMeaning", occurrence: 1 }] },
};
for (const page of [4, 9]) {
  trial["123638"][page] = [{ name: "LDL-P", occurrence: 1, field: "unit" }];
  trial["123638"][page + 1] = [
    "HDL-P (total)",
    "SMALL LDL-P",
    "LARGE VLDL-P",
    "SMALL LDL-P",
    "LARGE HDL-P",
  ].map((name, i, names) => ({
    name,
    occurrence: names.slice(0, i + 1).filter((n) => n === name).length,
    field: "unit",
  }));
}
