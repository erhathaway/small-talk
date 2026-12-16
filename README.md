# Small Talk

Small Talk is an internal demo for providers to review Labcorp results and discuss them in chat. Use synthetic data only.

## Local setup

1. Install [Bun](https://bun.sh/) and Node.js 22.17 or newer.
2. From the repository root, run `bun install`, then `bun run dev`.
3. Open [localhost:5173](http://localhost:5173) and choose **View sample report**. The homepage and [sample](http://localhost:5173/sample) need no credentials.

For the [provider workspace](http://localhost:5173), follow [Neon setup](docs/sveltekit/03-authentication.md#database-setup), then restart `bun run dev`. Use `DEV_AUTH_ROLE=provider` or `admin` with the local bypass enabled. Set `APP_URL` to the hosted HTTPS origin for invitation links.

Run `bun run check`, `bun run lint`, and `bun test` from the root. To preview a production build, run `bun run build` followed by `bun run preview`.

## Labcorp fixtures

Eight reviewed sample PDFs are committed in [reports](fixtures/labcorp/reports/) for reproducible, offline parser runs. A normal clone includes them.

- Run `bun run fixtures:download-labcorp-samples` to verify checksums and fetch missing files. Append IDs such as `322000 005009` to select a subset. Use `git restore -- fixtures/labcorp/reports/<file>.pdf` to restore a missing tracked copy offline.
- To extend the set, review an authorized [Labcorp sample](https://www.labcorp.com/tests/322000/metabolic-panel-14-comprehensive), run `shasum -a 256 path/to/sample.pdf`, and add its six-digit ID, name, and hash to [samples.ts](fixtures/labcorp/samples.ts). Rerun the command with that ID, then use `git add -f -- fixtures/labcorp/reports/<file>.pdf` to commit only the reviewed PDF alongside the manifest.

## Documentation

See the [design system](docs/sveltekit/05-design-system.md) and [demo milestones](docs/06-hot-paths.md). See the [architecture](docs/01-architecture.md), [domain model](docs/02-domain-model.md), [limitations](docs/03-limitations.md), [decisions](docs/04-decisions.md), and [open questions](docs/05-open-questions.md).
