# Scripts

- Keep routine sample commands in `scripts/fixtures/`. Group experiments under `scripts/experiments/` by topic, with each command beside its scorer, helpers and tests.
- Import shared extraction logic from `workflow/extract-lab-results-from-pdf/` and reviewed rows from `fixtures/labcorp/references.ts`. Keep routine fixture commands independent of experiments.
- Give each command a header with a root-level Bun example, the inputs it expects, where to find its output, and whether it makes paid calls. Explain which earlier run supplies each timestamp. In helpers and tests, describe the mistake the check is designed to catch.
- Register commands in the root `package.json` and resolve repository paths relative to the script.
- Use descriptive action names for Bun commands and matching filenames. For workflow fixtures, take the fixture set and ID as arguments and scope `--all` to the selected set.
- Return a nonzero exit status on failure and identify the affected sample. Keep downloader tests offline.

## Fixture commands

- Keep fixture downloads repeatable. Check existing files before fetching and verify new bytes before writing.
- Keep `fixtures:inspect-pdf-evidence` offline. Use PDF.js for text, rendering, and page windows. Convert one-based page numbers to zero-based indices only at the extraction boundary. Compare copied pages before drawing overlays. Keep physical page numbers and fragment IDs tied to the original PDF. Treat known-row matches as fixture checks only.
- Use `fixtures:extract-lab-results-from-pdf` for the standalone SDK. Keep fixture selection and the loopback listener in the runner. Require an explicit `--live` for paid calls. Never recover live runs during offline replay.

## Experiments

- Keep paid `fixtures:compare-pdf-inputs` calls explicit. Use `fixtures:score-pdf-inputs` offline to check saved responses against the same PDF and fragment index. Use `--strict` to require every reviewed row and citation. Preserve raw output alongside source-resolved fields. Report unscored rows separately.
- Use `fixtures:check-pdf-completeness` for paid page inventories and `fixtures:score-pdf-completeness` for offline replay. Require every requested page. Treat neighbor text as context only and check evidence on the primary page.
- In completeness scoring, resolve candidates before consulting reviewed IDs. Reuse only column positions from an explicitly continued panel with matching specimen ID. Grade text cells, visual evidence and passage matches separately. Keep unresolved rows in the failure count. Use `layout` for the explicit chart fields trial.
- Use `fixtures:review-pdf-images` with a full layout run ID for paid review of automatically selected pages. Use `fixtures:score-pdf-images` with `--auto` for offline comparison. Keep selection independent of fixture answers. Omit the layout ID from review and `--auto` from scoring to repeat the fixed trial. Preserve both readings and report symbol differences separately.
- Run `fixtures:check-pdf-completeness` in `consensus` mode for three concurrent calls per page. Score with `--slot=1`, `--slot=2`, `--slot=3` or `--consensus`. Preserve each slot and its response ID. Keep whole-note voting separate from passage support and image review separate from voting.
- Run `fixtures:reconcile-pdf-reports labcorp <id|--all> <consensus-run-id>` offline against complete page sets. Keep uncertain pages in `review.json` outside `document.json`. Grade against fixture inventories only after grouping and evidence resolution.

## Database maintenance

- Run database maintenance against the direct Neon connection. Keep seeding idempotent and reject mismatched synthetic account IDs. Copy only introspected TypeScript files into `generated/`.
