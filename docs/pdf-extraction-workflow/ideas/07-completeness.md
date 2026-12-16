# Completeness and page overlap

**Recommendation.** Send one physical page as the PDF. Keep neighboring text available for continued headings or missing context. Only the primary page owns results. If the specimen changes or continuity is uncertain, keep the pages separate. An overlapping call never adds a consensus vote. The experiment supports manual selection of context. Automatic continuation detection remains open.

## What counts

The [page inventory](../../../fixtures/labcorp/coverage.ts) covers 32 pages across eight Labcorp samples. It counts printed occurrences, including recaps. These are not 191 unique measurements. Seven pages have no current results. A page with only report details or narrative must still return its own metadata and notes.

- Match each current name and value once on its physical page. A second appearance of the same result in a different panel needs a second output. Count missing and extra rows independently. Values are exact strings. For coverage only, names ignore case, whitespace and hyphen versus minus.
- Score historical points by name, exact value and printed date, including points that repeat a current value. Keep same-date points distinct. Panel assignment and chronology require additional checks.
- Compare specimen ID, date of birth, collection date and report date on each page, including required nulls. Compare dates without times and tolerate hyphen versus minus in IDs. Accession numbers, service dates and issue dates cannot fill these fields.
- Look for 54 selected note passages, ignoring case, whitespace and hyphen versus minus. This checks the presence of each passage, not full narrative fidelity, order or association with a test.
- Independently check the [102 reviewed rows](06-evidence-and-consensus.md) for exact resolved name, value, flag, unit, interval and cell IDs. Check the primary text for unsupported result names, values, historical points and metadata. Presence alone cannot verify a row, specimen association or unit.

## Observations

One high-reasoning GPT-6 Luna request per primary page per setting. The two full comparisons below use identical instructions and one PDF page. Only the neighboring text changes. A first or last page has at most one neighbor.

| Check                                                    | Primary PDF | Primary PDF and neighbor text |
| -------------------------------------------------------- | ----------: | ----------------------------: |
| Pages returned                                           |       32/32 |                         32/32 |
| Current name/value matches before separating subtitles   |     190/191 |                       188/191 |
| Current matches after separating subtitles               |     191/191 |                       191/191 |
| Extra current occurrences after resolution               |           0 |                             0 |
| Historical points with dates                             |       10/10 |                         10/10 |
| Metadata checks, including nulls                         |     128/128 |                       128/128 |
| Selected note passages found                             |       54/54 |                         54/54 |
| Exact reviewed rows and cell references after resolution |     102/102 |                       102/102 |
| Total tokens                                             |     154,736 |                       185,981 |
| Gateway cost                                             |    $0.03313 |                      $0.03023 |

Neighbor text added 20% more total tokens without improving the checked coverage. The actual charge was slightly lower in this run. Token mix and caching can affect billing. Each setting was sampled once across the set. All 119 calls across the full runs, exploratory runs and targeted repeats cost $0.12896.

**Resolution rules.** Some calls folded a separately printed chart subtitle such as `(calculated)` into the name. Split it only when the primary page shows a unique label, aligned subtitle underneath and matching adjacent value. Preserve all three source IDs. Leave inline parentheticals intact. The primary run also transcribed three CBC intervals as `0-0`. Allow spacing differences around the separator between two unsigned numeric endpoints when locating a unique cell. Return the native `0 - 0`. Keep original responses. These rules were developed on the samples and replayed offline.

## Why page ownership matters

The initial prompt on individual pages produced four unmatched names, 14 extra current entries and three metadata discrepancies. Examples included historical points counted twice, measurements mentioned only in prose and a sample label used as a specimen ID.

With the initial prompt and a combined three-page PDF, the model copied five current results and four historical points from 123638 page 7 onto page 8. Both pages share a specimen. Page 8 has no results. All nine imported entries failed the primary-page text check. The model also used an issue date for a report date on 322000 page 4. Those trials covered ten boundary and continuation pages. They differed from the final runs in both instructions and packaging, so the effect of each change is uncertain.

The revised prompt explicitly distinguishes report dates, specimen identifiers, history, diagnostic categories, printed results and narrative mentions. The overlap variant attaches only the primary PDF and labels adjacent native text as context. Both full runs kept 123638 pages 2 and 7 as continued panels, preserved the CBC case change between pages 2 and 3, and left all seven zero-result pages empty.

## Remaining gaps

The checks establish coverage within this inventory. The two runs disagreed on the LP-IR chart scale `0-100` as a unit, interval or absent field, and on whether a potassium interval includes the unit. These fields are outside the 102 exact rows. Keep them unresolved until independently verified. The [field and chart audit](08-field-and-chart-audit.md) extends offline scoring to the other 89 occurrences. The stricter scorer returns a failing exit code for both saved runs. Reports from other labs, scans, truly split rows, document-wide report grouping and complete narrative attribution remain untested.

## Reproduce

Each of these paid commands makes 32 calls using `AI_GATEWAY_API_KEY` and slot 1 in the root `.env.local`. The default mode is `primary`. Use a single fixture ID and optional physical pages for a smaller trial.

```sh
bun run experiment:check-pdf-completeness labcorp --all primary
bun run experiment:check-pdf-completeness labcorp --all overlap
bun run experiment:check-pdf-completeness labcorp 123638 overlap 2 7 8
```

Use the printed run ID and the same scope to score offline. Missing pages fail the command. Inspect the raw responses and coverage JSON under `outputs/check-pdf-completeness/labcorp/<id>/<run-id>/`.

```sh
bun run experiment:score-pdf-completeness labcorp --all <run-id>
bun run experiment:score-pdf-completeness labcorp 123638 <run-id> 2 7 8
```

The exploratory modes `alone`, `previous` and `both` use the initial prompt and a single PDF window containing the primary page alone, with its predecessor or with both neighbors. Keep them for reproducing failure cases.
