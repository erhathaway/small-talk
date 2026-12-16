# How do we know which 70 is the glucose result?

Open [the sample report](../../fixtures/labcorp/reports/322000-comprehensive-metabolic-panel.pdf#page=1) and find **Glucose** on the first page. Here is the part of the row we care about.

| Test | Result | Flag | Units | Reference interval |
| --- | --- | --- | --- | --- |
| Glucose | **70** | | mg/dL | **70**-99 |

The first **70** tells us what the lab measured. The second **70** is the lower end of the range the lab printed for comparison. Searching the page for “70” finds both. If someone clicks the source for the result, we want to take them to the first one.

## 1. How does a computer see this row?

We see a table. The PDF gives us pieces of text and their positions on the page. [The page reader](../../workflow/extract-lab-results-from-pdf/page.ts) gives each piece an address so we can find it again.

| Address in this PDF | Text | What its position tells us |
| --- | --- | --- |
| `1.108` | Glucose | This is the test name. |
| `1.110` | 70 | This is under RESULT. |
| `1.112` | mg/dL | This is under UNITS. |
| `1.114` | 70-99 | This is under REFERENCE INTERVAL. |

Read `1.110` as “page 1, piece 110.” The numbers have gaps because we skip blank pieces without renumbering the rest. The blank flag column has no text to point to.

You can see the same addresses in the [hand-checked example](../../fixtures/labcorp/expected/322000-comprehensive-metabolic-panel.json). We use that file to check our work after reading the PDF. The AI never sees the answer key.

## 2. Why ask three times?

Imagine three people reading the row separately. Each writes down the test name, result, unit, range and any flag. In the code, one independent attempt is a **slot**. The same AI model can make all three attempts. Each sees the page without seeing the others’ answers.

In the saved example, all three read the result as `70`. Suppose one had read `76`. [The comparison step](../../workflow/extract-lab-results-from-pdf/page-consensus.ts) would keep `70` for checking and record which reader disagreed. It repeats that comparison for the unit, range and other parts of the row. This is what the code calls **consensus**.

All three readers could make the same mistake. We still need to answer two questions. Where did the number come from? Which report does it belong to?

## 3. How do we check the answer?

[The row checker](../../workflow/extract-lab-results-from-pdf/evidence.ts) starts at “Glucose” and looks across the same line. It uses the headings above the line to decide where each column starts and ends. That puts `1.110` under RESULT and `1.114` under REFERENCE INTERVAL.

This also explains three labels you’ll see in the output.

- **Reported** means we can point to the printed answer. The glucose value is `70`.
- **Missing** means we found the right row and could see that a space was empty. Here the lab left the flag column blank. We leave it blank too.
- **Unverified** means we have a possible answer but cannot confirm it. For example, if two identical rows fit and we cannot tell which one the reader meant, we keep the possible answer for review.

We never fill in a missing flag by comparing the number with the range ourselves. That would add our own conclusion to the lab’s words.

## 4. How can I follow a citation back to the PDF?

A **citation** is a link from an answer to the place it came from. In this example, the first report in `document.json` contains this entry for the glucose value.

```json
{
  "status": "reported",
  "value": "70",
  "sourceIds": ["report-1-s7"]
}
```

Find `report-1-s7` in that report’s `sources` list. It points to page 1, piece 110. The range has a separate link to piece 114. The link names can change between runs, so always follow the one saved with the answer.

[The citation code](../../workflow/extract-lab-results-from-pdf/citations.ts) records the link. [The report checks](../../types/lab-report.ts) make sure it leads to matching text within the same report.

## 5. Why is page 6 different?

On [page 6](../../fixtures/labcorp/reports/322000-comprehensive-metabolic-panel.pdf#page=6), the reader picked out potassium `3.8`. A second look at the picture even confirmed the words “WITHIN GOAL” for the symbol beside it. That tells us what the lab printed. It still leaves open **which blood sample the page describes**.

A specimen ID is the lab’s number for a sample. Page 5 repeats the preceding sample number under another label, “Accession.” Page 6 has neither number. A matching date and a neighboring page are too little to connect the results safely.

| Pages | Where the workflow puts them |
| --- | --- |
| 1 | First report in `document.json` |
| 2–5 | Second report in `document.json` |
| 6 | Under `unassigned` in `review.json`, including potassium and eGFR |

[The page grouping rules](../../workflow/extract-lab-results-from-pdf/group-pages.ts) explain the decision. This [known limitation](03-limitations.md#unassigned-pages) matters when counting results. We can read a number correctly and still have to leave it out of both reports.

## Try it without paying for an AI call

From the repository root, after [local setup](../../README.md#local-setup), run the following command.

```sh
bun run fixtures:inspect-pdf-evidence labcorp 322000
```

Open `pages/001.png` in the folder printed by the command. Find the glucose row and compare the positions of the result and the range. This command only examines the PDF.

If you already have a saved three-reader run, open `outputs/extract-lab-results-from-pdf/labcorp/322000/<timestamp>/`. Follow the same row through these files.

| Question | File to open |
| --- | --- |
| What text did the PDF give us? | `pages/1/index.json` |
| What did the first reader see? | `slots/1/1.json` |
| What did the three readers agree on? | `pages/1/candidate.json` |
| Which results could we connect to a report? | `document.json` |
| What needs a developer’s attention? | `review.json` |

The sample PDF is included in the repository. Saved runs stay on the computer that made them. See [running the workflow](01-design.md#2-developer-experience) for replay and paid options.
