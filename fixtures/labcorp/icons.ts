// Reviewed symbols with an explicit legend on the same page. Coordinates
// are centers in the 1.5x PDF.js viewport, before adding the text overlay.
export const tableIcons: Record<
  string,
  Record<string, [y: number, legend: number]>
> = {
  "005009:3": {
    WBC: [362, 324],
    MCH: [465, 322],
    MCHC: [485, 322],
    RDW: [506, 322],
    "Lymphs (Absolute)": [670, 322],
    "Monocytes(Absolute)": [691, 322],
    "Immature Grans (Abs)": [773, 322],
  },
  "235010:2": {
    "Cholesterol, Total": [363, 196],
    Triglycerides: [383, 196],
    "HDL Cholesterol": [403, 196],
    "LDL Chol Calc (NIH)": [445, 196],
    "LDL/HDL Ratio": [522, 196],
  },
  "303756:2": {
    "Cholesterol, Total": [363, 142],
    Triglycerides: [383, 142],
    "LDL Chol Calc (NIH)": [445, 142],
  },
};
