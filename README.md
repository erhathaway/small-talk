# Small Talk

Small Talk is an internal demo for providers to review Labcorp results and discuss them in chat. Use synthetic data only.

## Local setup

1. Install [Bun](https://bun.sh/) and Node.js 22.17 or newer.
2. From the repository root, run `bun install`, then `bun run dev`.
3. Open [localhost:5173](http://localhost:5173) and choose **View sample report**. The homepage and [sample](http://localhost:5173/sample) need no credentials.

For connected services, copy `.env.example` to `.env.local` if absent and set the [environment variables](docs/01-architecture.md#environment-configuration).

For the [provider workspace](http://localhost:5173), follow [Neon setup](docs/sveltekit/03-authentication.md#database-setup), then restart `bun run dev`. Use `DEV_AUTH_ROLE=provider` or `admin` with the local bypass enabled. Set `APP_URL` to the hosted HTTPS origin for invitation links.

For [provider reports](docs/sveltekit/06-provider-reports.md), apply pending SQL with `bun run db:migrate`, set `AI_GATEWAY_API_KEY` and restart as a provider. Open [Clients](http://localhost:5173/clients) and upload a synthetic PDF. Hosted uploads require private Blob storage. See [account deletion settings](docs/sveltekit/03-authentication.md#account-deletion).

Run `bun run typecheck`, `bun run check`, `bun run lint`, and `bun test` from the root. To preview a production build, run `bun run build` followed by `bun run preview`.

For [admin extractions](http://localhost:5173/admin/extractions), use the seeded admin with `DEV_AUTH_BYPASS=true`, `DEV_AUTH_ROLE=admin` and `AI_GATEWAY_API_KEY` in `.env.local`. Restart `bun run dev`. Choose a fixture or upload a synthetic PDF. Runs incur Gateway charges. Development saves runs under `outputs/admin-extractions/`. See [run history and private production storage](docs/admin-extractions/01-design.md).

## Labcorp fixtures

Eight reviewed sample PDFs are committed in [reports](fixtures/labcorp/reports/) for reproducible, offline parser runs. A normal clone includes them.

- Run `bun run fixtures:download-labcorp-samples` to verify checksums and fetch missing files. Append IDs such as `322000 005009` to select a subset. Use `git restore -- fixtures/labcorp/reports/<file>.pdf` to restore a missing tracked copy offline.
- Run `bun run debug:inspect-pdf-evidence labcorp 322000` for offline PDF.js text overlays and page-copy checks. Replace `322000` with `--all` for all eight. No credentials required. [Reading the results](docs/pdf-extraction-workflow/ideas/04-pdf-libraries.md#local-results).
- To extend the set, review an authorized [Labcorp sample](https://www.labcorp.com/tests/322000/metabolic-panel-14-comprehensive), run `shasum -a 256 path/to/sample.pdf`, and add its six-digit ID, name, and hash to [samples.ts](fixtures/labcorp/samples.ts). Rerun the command with that ID, then use `git add -f -- fixtures/labcorp/reports/<file>.pdf` to commit only the reviewed PDF alongside the manifest.

## PDF workflow

[Follow one glucose result from the PDF to its citation](docs/pdf-extraction-workflow/06-follow-one-result.md).

Set `AI_GATEWAY_API_KEY` in `.env.local` for a paid run. Use `bun run fixtures:extract-lab-results-from-pdf labcorp 322000 --live --slots 3` for consensus. Omit `--slots 3` for a one-model draft. Replace `322000` with `--all` to run four PDFs at a time by default. Use `--concurrency` for PDFs and `--page-concurrency` for pages per PDF. Both default to 4. Replace `--live` with `--replay <timestamp>` to reuse saved responses offline. Experiment commands use the `experiment:` prefix. See [workflow outputs](docs/pdf-extraction-workflow/01-design.md#3-local-output-and-replay) and the [fixture and experiment scripts](docs/pdf-extraction-workflow/01-design.md#4-directory-structure).

## Documentation

See the [design system](docs/sveltekit/05-design-system.md) and [demo milestones](docs/06-hot-paths.md). See the [architecture](docs/01-architecture.md), [domain model](docs/02-domain-model.md), [limitations](docs/03-limitations.md), [decisions](docs/04-decisions.md), and [open questions](docs/05-open-questions.md).
