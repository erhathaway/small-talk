import cbc from "./expected/005009-cbc-with-differential.json";
import metabolic from "./expected/322000-comprehensive-metabolic-panel.json";
import lipid from "./expected/303756-lipid-panel.json";
import ratio from "./expected/235010-lipid-panel-with-ratio.json";

// Each occurrence belongs to a physical page. A printed recap is counted
// here even when it describes the same blood draw as a preceding table.
type Pair = [name: string, value: string];
type Page = {
  specimen: string | null;
  dob: string;
  collected: string | null;
  reported: string | null;
  results: Pair[];
  notes: string[];
  history: [string, string, string][];
};
function reviewed(
  file: typeof cbc | typeof metabolic | typeof lipid | typeof ratio,
  page: number,
): Pair[] {
  return file.observations
    .filter((r) => r.page === page)
    .map((r) => [r.name, r.value]);
}
function pairs(names: string[], values: string[]): Pair[] {
  if (names.length !== values.length)
    throw Error("Incomplete coverage reference");
  return names.map((name, i) => [name, values[i]!]);
}
const nmrDate = "06/18/2024";
const lipids = reviewed(lipid, 1).map(([name]) => name);
const particleNames = [
  "LDL-P",
  "LDL-C (NIH Calc)",
  "HDL-C",
  "Triglycerides",
  "Cholesterol, Total",
  "HDL-P (Total)",
  "Small LDL-P",
  "LDL Size",
  "Large VLDL-P",
  "Small LDL-P",
];
const continuation = [
  "Large HDL-P",
  "VLDL Size",
  "LDL Size",
  "HDL Size",
  "LP-IR Score",
];
const chart = ["LDL-P", "LDL-C", "HDL-C", "Triglycerides", "Total Cholesterol"];
const chart2 = [
  "HDL-P (total)",
  "SMALL LDL-P",
  "LDL SIZE",
  "LARGE VLDL-P",
  "SMALL LDL-P",
  "LARGE HDL-P",
  "VLDL SIZE",
  "LDL SIZE",
  "HDL SIZE",
  "LP-IR SCORE",
];
const fasting = "LP-IR Score is inaccurate if patient is non-fasting.";
const particles =
  "Small LDL-P and LDL Size are associated with CVD risk, but not after LDL-P is taken into account.";
const history: Pair[] = [
  ["LDL-P", "575"],
  ["LDL-C", "102"],
  ["LDL-P", "890"],
  ["LDL-C", "79"],
];
const concern =
  "Consider evaluating for Familial Hypercholesterolemia(FH), if clinically indicated.";
const guidance = "Glycemic control for adults with diabetes: <7.0";
const deficiency =
  "Vitamin D deficiency has been defined by the Institute of Medicine and an Endocrine Society practice guideline as a level of serum 25−OH vitamin D less than 20 ng/mL (1,2).";
const risk = "Relative Risk for Future Cardiovascular Event";

function page(
  specimen: string | null,
  dob: string,
  collected: string | null,
  reported: string | null,
  results: Pair[] = [],
  notes: string[] = [],
  history: Pair[] = [],
): Page {
  return {
    specimen,
    dob,
    collected,
    reported,
    results,
    notes,
    history: history.map(([name, value]) => [name, value, nmrDate]),
  };
}

export const coverage: Record<string, Page[]> = {
  "001453": ["225-988-9003-0", "225-988-9004-0"].map((id, i) =>
    page(
      id,
      "12/18/1985",
      "08/13/2018",
      "08/13/2018",
      [["Hemoglobin A1c", i ? "5.7" : "4.9"]],
      [guidance, "Prediabetes: 5.7 - 6.4", "Diabetes: >6.4"],
    ),
  ),
  "005009": [
    page(
      "295-992-9301-0",
      "01/01/2009",
      "10/22/2024",
      "10/23/2024",
      reviewed(cbc, 1),
      [
        "Called/faxed to TEST",
        "Ovalocytes present.",
        "Platelet count verified by examination of peripheral blood smear.",
        "Verified by microscopic examination.",
        "Slide checked by Pathologist.",
        "Pancytopenia with abnormal promyelocytes and circulating blasts suspicious for acute leukemia possibility acute promyelocytic leukemia.",
        "Fax requested.",
      ],
    ),
    page("295-992-9301-0", "01/01/2009", "10/22/2024", "10/23/2024"),
    page(
      "258-992-9204-0",
      "01/02/1980",
      "09/15/2026",
      "09/15/2026",
      reviewed(cbc, 3),
      [
        "The immature granulocyte count includes metamyelocytes, myelocytes, and promyelocytes.",
        "It does not include bands or blast cells.",
      ],
    ),
    page("258-992-9204-0", "01/02/1980", "09/15/2026", "09/15/2026"),
    page(
      "258-992-9203-0",
      "01/01/1980",
      "09/15/2026",
      "09/15/2026",
      pairs(
        reviewed(cbc, 3)
          .slice(0, 19)
          .map(([name]) => name),
        [
          "7.9",
          "5.00",
          "13.5",
          "42.3",
          "85",
          "27.0",
          "31.9",
          "12.8",
          "250",
          "60",
          "30",
          "7",
          "2",
          "1",
          "4.7",
          "2.4",
          "0.5",
          "0.2",
          "0.1",
        ],
      ),
    ),
    page("258-992-9203-0", "01/01/1980", "09/15/2026", "09/15/2026"),
  ],
  "081950": ["334−988−9503−0", "334−988−9504−0"].map((id, i) =>
    page(
      id,
      "01/11/90",
      "11/28/16",
      null,
      [["Vitamin D, 25−Hydroxy", i ? "17.9" : "58.4"]],
      [
        deficiency,
        "The Endocrine Society went on to further define vitamin D insufficiency as a level between 21 and 29 ng/mL (2).",
      ],
    ),
  ),
  "120766": ["334−988−9525−0", "334−988−9526−0"].map((id, i) =>
    page(
      id,
      "01/11/90",
      "11/28/16",
      null,
      [["C−Reactive Protein, Cardiac", i ? "25.22" : "1.22"]],
      [risk, "<1.00", "1.00 − 3.00", ">3.00"],
    ),
  ),
  "123638": ["170-992-9005-0", "170-992-9006-0"].flatMap((id, i) => [
    page(
      id,
      "01/01/1992",
      nmrDate,
      nmrDate,
      pairs(
        particleNames,
        i
          ? [
              "575",
              "102",
              "34",
              "800",
              "275",
              "26.9",
              "141",
              "20.0",
              "9.6",
              "141",
            ]
          : [
              "890",
              "79",
              "67",
              "66",
              "159",
              "34.1",
              "247",
              "21.4",
              "1.0",
              "247",
            ],
      ),
      [particles],
    ),
    page(
      id,
      "01/01/1992",
      nmrDate,
      null,
      pairs(
        continuation,
        i
          ? ["3.5", "49.7", "20.0", "9.0", "63"]
          : ["13.3", "44.0", "21.4", "9.9", "<25"],
      ),
      [
        fasting,
        "The LP-IR score is a laboratory developed index that has been associated with insulin resistance and diabetes risk and should be used as one component of a physician's clinical assessment.",
      ],
      i ? history : [],
    ),
    page(id, "01/01/1992", nmrDate, nmrDate),
    page(
      id,
      "01/01/1992",
      nmrDate,
      nmrDate,
      pairs(
        chart,
        i
          ? ["575", "102", "34", "800", "275"]
          : ["890", "79", "67", "66", "159"],
      ),
      [],
      i ? history : history.slice(2),
    ),
    page(
      id,
      "01/01/1992",
      nmrDate,
      nmrDate,
      pairs(
        chart2,
        i
          ? [
              "26.9",
              "141",
              "20.0",
              "9.6",
              "141",
              "3.5",
              "49.7",
              "20.0",
              "9.0",
              "63",
            ]
          : [
              "34.1",
              "247",
              "21.4",
              "1.0",
              "247",
              "13.3",
              "44.0",
              "21.4",
              "9.9",
              "<25",
            ],
      ),
      [particles, fasting],
    ),
  ]),
  "235010": [
    page(
      "162-988-9030-0",
      "11/13/1959",
      "06/10/2024",
      "06/10/2024",
      reviewed(ratio, 1),
      ["Avg.Risk"],
    ),
    page(
      "162-988-9031-0",
      "11/13/1959",
      "06/10/2024",
      "06/10/2024",
      pairs(
        [...lipids, "LDL/HDL Ratio"],
        ["270", "200", "39", "38", "193", "4.9"],
      ),
      [concern, "Avg.Risk"],
    ),
  ],
  "303756": [
    page(
      "162-988-9052-0",
      "07/04/1992",
      "06/10/2024",
      "06/10/2024",
      reviewed(lipid, 1),
    ),
    page(
      "162-988-9053-0",
      "07/04/1992",
      "06/10/2024",
      "06/10/2024",
      reviewed(lipid, 2),
      [concern],
    ),
  ],
  "322000": [
    page(
      "301-992-9005-0",
      "11/13/1959",
      "10/28/2022",
      "10/31/2022",
      reviewed(metabolic, 1),
    ),
    page(
      "301-992-9006-0",
      "11/13/1959",
      "10/28/2022",
      "10/31/2022",
      [...reviewed(metabolic, 2), ["Interpretation", "Note"]],
      ["We presume eGFR", "target blood pressure"],
    ),
    page(
      "301-992-9006-0",
      "11/13/1959",
      "10/28/2022",
      null,
      [],
      [
        "Assessment of albuminuria",
        "Calcium is within goal",
        "Interpretations require simultaneous measurements",
        "Most recent order does not include a fasting Lipid Panel.",
        "CBC is recommended by guidelines",
      ],
    ),
    page("301-992-9006-0", "11/13/1959", "10/28/2022", null),
    page(
      null,
      "11/13/1959",
      null,
      null,
      [["CURRENT eGFR", "52"]],
      [
        "We presume eGFR",
        "Calcium is within goal",
        "Interpretations require simultaneous measurements",
        "Most recent order does not include a CBC Panel or iron studies.",
      ],
    ),
    page(
      null,
      "11/13/1959",
      null,
      null,
      [
        ["eGFR", "52"],
        ["POTASSIUM", "3.8"],
      ],
      ["YOUR POTASSIUM IS NORMAL.", "THINGS YOU NEED TO KNOW"],
    ),
  ],
};
