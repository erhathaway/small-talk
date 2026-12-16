# Small Talk

Small Talk is an internal demo for providers to review Labcorp results and discuss them in chat. Use synthetic data only.

## Local setup

1. Install [Bun](https://bun.sh/) and Node.js for the Workflow CLI. Check `bun --version` and `node --version`.
2. Run `bun install` once from the repository root. All directories share the root [package.json](package.json).

For connected services, copy `.env.example` to `.env.local` if absent and set the [environment variables](docs/01-architecture.md#environment-configuration).

## Labcorp fixtures

Eight reviewed sample PDFs are committed in [reports](fixtures/labcorp/reports/) for reproducible, offline parser runs. A normal clone includes them.

- Run `bun run fixtures:download-labcorp-samples` to verify checksums and fetch missing files. Append IDs such as `322000 005009` to select a subset. Use `git restore -- fixtures/labcorp/reports/<file>.pdf` to restore a missing tracked copy offline.
- Run `bun run fixtures:inspect-pdf-evidence labcorp 322000` for offline PDF.js text overlays and page-copy checks. Replace `322000` with `--all` for all eight. No credentials required. [Reading the results](docs/pdf-extraction-workflow/ideas/04-pdf-libraries.md#local-results).
- To extend the set, review an authorized [Labcorp sample](https://www.labcorp.com/tests/322000/metabolic-panel-14-comprehensive), run `shasum -a 256 path/to/sample.pdf`, and add its six-digit ID, name, and hash to [samples.ts](fixtures/labcorp/samples.ts). Rerun the command with that ID, then use `git add -f -- fixtures/labcorp/reports/<file>.pdf` to commit only the reviewed PDF alongside the manifest.

## PDF workflow

[Follow one glucose result from the PDF to its citation](docs/pdf-extraction-workflow/06-follow-one-result.md).

Set `AI_GATEWAY_API_KEY` in `.env.local` for a paid run. Use `bun run fixtures:extract-lab-results-from-pdf labcorp 322000 --live --slots 3` for consensus. Omit `--slots 3` for a one-model draft. Replace `--live` with `--replay <timestamp>` to reuse saved responses offline. See [workflow outputs](docs/pdf-extraction-workflow/01-design.md#3-local-output-and-replay) and the [fixture and experiment scripts](docs/pdf-extraction-workflow/01-design.md#4-directory-structure).

Run `bun run typecheck` and `bun test` from the repository root.

## Documentation

Start with the [demo milestones](docs/06-hot-paths.md). See the [architecture](docs/01-architecture.md), [domain model](docs/02-domain-model.md), [limitations](docs/03-limitations.md), [decisions](docs/04-decisions.md), and [open questions](docs/05-open-questions.md).
