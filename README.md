# Small Talk

Small Talk is an internal demo for providers to review lab reports and discuss them in chat. **Use synthetic data only.**

## Local setup

Use macOS or Linux with Git, [Bun](https://bun.sh/) (use 1.4.3 to match CI), [Node.js](https://nodejs.org/) 22.17+ and [PostgreSQL 18](https://www.postgresql.org/download/). You can explore the seeded workspace without any cloud accounts or API keys.

Install the PostgreSQL server tools. Small Talk starts a private server per checkout, so you can skip starting a system service.

- On macOS with Homebrew, run `brew install postgresql@18`, then `export PATH="$(brew --prefix postgresql@18)/bin:$PATH"`.
- On Debian or Ubuntu with PostgreSQL 18 installed, run `export PATH="/usr/lib/postgresql/18/bin:$PATH"`.

Add the matching `export` line to your shell profile so it applies in new terminals. Verify that all three PostgreSQL commands print version 18.

```sh
git --version
bun --version
node --version
initdb --version
pg_ctl --version
psql --version
```

Clone the repository into a short path for the PostgreSQL socket. Run all Bun commands from the repository root as your regular user.

```sh
git clone https://github.com/erhathaway/small-talk.git
cd small-talk
bun install
bun run db:setup
bun run dev
```

Open the URL Vite prints, usually [localhost:5173](http://localhost:5173). **Clients** should show eight sample clients as the seeded admin. Select a client to open **Reports**. The [sample PDFs](#managing-labcorp-fixtures) are available for upload. Processing one incurs charges.

Setup creates `.env.local` from [.env.example](.env.example) if missing and preserves existing settings. It initializes PostgreSQL in `.postgres/`, applies migrations and seeds both demo accounts. The app and workflow steps connect over the same private socket. Keep `--hosted` out of local commands.

For live extraction, chat and research, set `AI_GATEWAY_API_KEY` in `.env.local` using a [Vercel AI Gateway key](https://vercel.com/d?title=AI+Gateway+API+Keys&to=%2F%5Bteam%5D%2F~%2Fai-gateway%2Fapi-keys) and restart Vite. **Live runs cost money**, including [background searches and summaries](docs/sveltekit/06-provider-reports.md#client-chat).

## Everyday development

- **Start** with `bun run dev`. After dependency changes, run `bun install`. After pulling new SQL migrations, run `bun run db:setup` before starting the app. Repeating setup preserves existing reports.
- **Stop** Vite with Ctrl+C. PostgreSQL keeps running until you run `bun run db:stop`.
- **Test password sign-in** with [local authentication](#local-authentication). The default shortcut previews Users with account changes disabled.
- **Switch roles with the local shortcut** by setting `DEV_AUTH_ROLE=provider` in `.env.local` and restarting Vite. Set it back to `admin` to return to the admin account.

## Checks and production preview

Run checks from the repository root.

- `bun run typecheck` checks TypeScript types.
- `bun run check` refreshes SvelteKit types and checks Svelte components.
- `bun run lint` checks formatting with Prettier.
- `bun test` runs the offline suite. Database integration tests skip by default. Use only a [disposable migrated checkout](docs/sveltekit/06-provider-reports.md#database-checks) for those tests.
- `bun run db:check-migrations` runs the [required PR migration check](docs/sveltekit/07-deployment.md#required-pr-migration-check) in disposable PostgreSQL 18 clusters. Fetch `origin/main` first to test against the latest base.

Stop Vite with Ctrl+C before switching to a production preview. Then run these commands in order.

1. `bun run build` creates the production build.
2. `bun run preview` serves the public homepage, usually at [localhost:4173](http://localhost:4173). Use `bun run dev` for seeded access.

## Local authentication

By default, `bun run dev` uses a seeded admin account with provider access. It skips password sign-in and session verification. **Permission checks still apply.** The app checks provider access, client ownership and admin privileges on the server.

To test sign-in and manage accounts, run `bun run db:setup`, set `DEV_AUTH_BYPASS=false` in `.env.local` and restart Vite. Better Auth runs inside SvelteKit using the checkout’s PostgreSQL database.

| Local access | Email | Password |
|---|---|---|
| Provider + Admin | `admin@example.invalid` | `smalltalk-admin` |
| Provider | `provider@example.invalid` | `smalltalk-provider` |

Under **Admin → Users**, approve an email for registration or create a login directly. Choose **Provider** or **Provider + Admin**. Share the link and any credentials privately. No email is sent. Invited admins need [ownership confirmation](docs/sveltekit/03-authentication.md#invitation-and-registration).

Use **⋯** beside another user to [manage access](docs/auth/01-design.md#managing-users), set a password, sign them out or delete the account. Use disposable accounts for deletion tests. Setup recreates missing local seeds. The two demo addresses are reserved. See [local account recovery](docs/sveltekit/03-authentication.md#local-development) for older checkouts with an address conflict.

## Outputs folder

> Local development saves uploaded PDFs and extraction outputs in the gitignored `outputs/` directory on your computer without using Vercel Blob.

Open **Admin → Storage** to copy the absolute path to `outputs/`. **Admin → Database** shows the PostgreSQL data folder and a copyable connection URL for this checkout.

Look in the repository root for these folders after your first upload or run.

```text
outputs/
├── provider-reports/
│   └── <document-id>/
│       ├── original.pdf
│       └── <extraction-id>/
├── admin-extractions/
└── extract-lab-results-from-pdf/
    └── labcorp/<sample-id>/<timestamp>/
```

- **Client uploads** — Each PDF has its own folder. Reprocessing adds a new extraction folder alongside the original PDF and earlier runs.
- **Admin runs** — `admin-extractions/` holds the run history and files for **Admin → Playground**.
- **Command-line runs** — In the timestamped sample folder, open `draft.json` for a single reader or `document.json` for [three-reader consensus results](docs/pdf-extraction-workflow/01-design.md#3-local-output-and-replay).

The local database lives in `.postgres/`. Both directories persist across restarts. Keep them together so saved reports can still open their source PDFs.

## Workflow SDK and dashboard

`bun run dev` runs the app, workflow steps and Workflow SDK dashboard on the same SvelteKit server. No separate workflow command or port is needed.

- **Inspect runs** — Open **Admin → Workflows** in a new tab. The dashboard uses the app’s address followed by `/admin/workflows`, usually [localhost:5173/admin/workflows](http://localhost:5173/admin/workflows).
- **Find local data** — The SDK keeps run state in the gitignored `.workflow-data/` directory. Small Talk saves PDFs and extraction files separately in the [Outputs folder](#outputs-folder).
- **In production** — Vercel manages workflow execution and run state. **Admin → Workflows** opens the project's Workflows dashboard on Vercel.

## Deploying to production

Follow the [first deployment checklist](docs/sveltekit/07-deployment.md#first-deployment) for Neon Auth, private Blob storage, Vercel configuration and release checks.

## Managing Labcorp fixtures

A fixture is a sample PDF you can reuse to test extraction. Every clone includes [eight reviewed Labcorp reports](fixtures/labcorp/reports/), so you can start without downloading anything.

- **Try a sample in the app** — Open a client’s upload dialog, choose **Labcorp sample**, select a report and click **Upload and process**. This starts a paid AI Gateway run.
- **Check the files** — Verify checksums and download only missing PDFs. The script leaves changed files untouched for review.

```sh
bun run fixtures:download-labcorp-samples
```

- **Check specific samples** — Append one or more six-digit test IDs, for example `322000 005009`.
- **Restore a missing PDF offline** — Run `git restore -- fixtures/labcorp/reports/<file>.pdf` with the tracked filename.

### Inspect PDF evidence offline

Check how PDF.js locates text and whether copying pages preserves their contents. This requires no credentials or AI calls.

```sh
bun run debug:inspect-pdf-evidence labcorp 322000
```

- **Inspect all eight samples** — Replace `322000` with `--all`.
- **Review the results** — Open `pages/001.png` in the printed output folder to see highlighted text. Open `run.json` for the [check results](docs/pdf-extraction-workflow/ideas/04-pdf-libraries.md#local-results).

### Add a Labcorp sample

1. Review a [Labcorp sample](https://www.labcorp.com/tests/322000/metabolic-panel-14-comprehensive) you have permission to include.
2. Run `shasum -a 256 path/to/sample.pdf` to calculate its checksum.
3. Add the six-digit test ID, name and checksum to [samples.ts](fixtures/labcorp/samples.ts).
4. Run `bun run fixtures:download-labcorp-samples <id>` with the new test ID.
5. Stage only the reviewed PDF with `git add -f -- fixtures/labcorp/reports/<file>.pdf` and commit it alongside `samples.ts`.

## Manually run PDF extraction workflow

[Follow one glucose result from the PDF to its citation](docs/pdf-extraction-workflow/06-follow-one-result.md).

For a paid run, set `AI_GATEWAY_API_KEY` in `.env.local`. Run three models and compare their results for Labcorp sample `322000` with this command.

```sh
bun run fixtures:extract-lab-results-from-pdf labcorp 322000 --live --slots 3
```

- **One-model draft** — Omit `--slots 3`. Each slot is an independent AI reader. One reader produces a draft. With three slots, the workflow compares all three readings of each page for consensus.
- **All samples** — Replace `322000` with `--all`.
- **Parallel PDFs** — Use `--concurrency` to set how many PDFs run at once. The default is 4.
- **Parallel pages** — Use `--page-concurrency` to set how many pages run at once per PDF. The default is 4.
- **Offline replay** — Replace `--live` with `--replay <timestamp>` to reuse [saved responses](docs/pdf-extraction-workflow/01-design.md#3-local-output-and-replay).
- **Experiments** — Look for the `experiment:` prefix in the [fixture and experiment scripts](docs/pdf-extraction-workflow/01-design.md#4-directory-structure).

## Documentation

See the [design system](docs/sveltekit/05-design-system.md), [authentication design](docs/auth/01-design.md), [AI chat plan](docs/ai/01-plan.md), [client and lab tools](docs/ai/06-step-3-plan.md) and [demo milestones](docs/06-hot-paths.md). See the [architecture](docs/01-architecture.md), [domain model](docs/02-domain-model.md), [limitations](docs/03-limitations.md), [decisions](docs/04-decisions.md), and [open questions](docs/05-open-questions.md).
