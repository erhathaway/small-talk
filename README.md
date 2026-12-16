# Small Talk

Small Talk is an internal demo for providers to review Labcorp results and discuss them in chat. Use synthetic data only.

## Local setup

1. Install [Bun](https://bun.sh/) and verify it with `bun --version`.
2. Run `bun install` once from the repository root. All directories share the root [package.json](package.json).
3. If the repository root has no `.env.local`, run `cp .env.example .env.local` there.
4. In `.env.local`, set the Neon connection strings, Better Auth secret, private Blob token, AI Gateway key, and model IDs. See [environment configuration](docs/01-architecture.md#environment-configuration).

## Labcorp fixtures

- Run `bun run fixtures:download-labcorp-samples` to verify the pinned PDFs in `fixtures/labcorp/reports/` offline and download any missing files. Append IDs such as `322000 005009` to select a subset.
- To extend the set, inspect an authorized [Labcorp sample report](https://www.labcorp.com/tests/322000/metabolic-panel-14-comprehensive), run `shasum -a 256 path/to/sample.pdf`, and add its six-digit ID, descriptive name, and hash to [samples.ts](fixtures/labcorp/samples.ts). Rerun the command with the new ID.

Run all tests from the repository root with `bun test`.

## Documentation

Start with the [demo milestones](docs/06-hot-paths.md). See the [architecture](docs/01-architecture.md), [domain model](docs/02-domain-model.md), [limitations](docs/03-limitations.md), [decisions](docs/04-decisions.md), and [open questions](docs/05-open-questions.md).
