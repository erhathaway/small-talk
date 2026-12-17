# Small Talk

Small Talk is an internal demo for providers to review Labcorp results and discuss them in chat. Use synthetic data only.

**Index**

- [Everyday development](#everyday-development)
- [Checks and production preview](#checks-and-production-preview)
- [Outputs folder](#outputs-folder)
- [Local setup](#local-setup)
- [Deploying to production](#deploying-to-production)
- [Managing Labcorp fixtures](#managing-labcorp-fixtures)
- [Manually run PDF extraction workflow](#manually-run-pdf-extraction-workflow)
- [Documentation](#documentation)

## Everyday development

- **Start** with `bun run dev`. After pulling new SQL migrations, run `bun run db:setup` before starting the app. Repeating setup preserves existing reports.
- **Stop** Vite with Ctrl+C. PostgreSQL keeps running until you run `bun run db:stop`.
- **Test password sign-in** with [local authentication](#local-authentication). The default shortcut previews Users with account changes disabled.
- **Switch roles in preview** by setting `DEV_AUTH_ROLE=provider` in `.env.local` and restarting Vite. Remove the setting to return to the admin account. See [database setup](docs/sveltekit/03-authentication.md#database-setup) for hosted commands.

## Checks and production preview

Run checks from the repository root.

- `bun run typecheck` checks TypeScript types.
- `bun run check` refreshes SvelteKit types and checks Svelte components.
- `bun run lint` checks formatting with Prettier.
- `bun test` runs the test suite.
- `bun run db:check-migrations` runs the [required PR migration check](docs/sveltekit/07-deployment.md#required-pr-migration-check) in disposable PostgreSQL 18 clusters. Fetch `origin/main` first to test against the latest base.

To preview the production build locally, run these commands in order.

1. `bun run build` creates the production build.
2. `bun run preview` serves it locally.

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

## Local setup

### 1. Prerequisites

Install [Bun](https://bun.sh/), Node.js 22.17+ and PostgreSQL 18 on macOS or Linux. The PostgreSQL installation includes `initdb` and `pg_ctl`. Both need to be on your shell’s `PATH`.

On macOS with Homebrew, run

```sh
brew install postgresql@18
export PATH="$(brew --prefix postgresql@18)/bin:$PATH"
```

Add the `export` line to your shell profile (for example, `~/.zshrc`) to keep it available in new terminals. Small Talk starts its own database server, so you can skip starting a system-wide Postgres service.

### 2. First run

From the repository root, install dependencies and set up the local database.

```sh
bun install
bun run db:setup
```

**Before starting the server**, open the newly created or existing `.env.local` and set `AI_GATEWAY_API_KEY` to a key from the [Vercel AI Gateway API Keys page](https://vercel.com/d?title=AI+Gateway+API+Keys&to=%2F%5Bteam%5D%2F~%2Fai-gateway%2Fapi-keys) for live PDF extraction, chat and web research. You can skip this step to explore the seeded workspace without making paid calls.

```dotenv
AI_GATEWAY_API_KEY=...
```

Start the development server.

```sh
bun run dev
```

Open the URL printed by Vite, usually [localhost:5173](http://localhost:5173). A fresh setup opens **Clients** as an admin with eight sample clients. No Neon credentials are required. If you see the sign-in page, use the [local demo credentials](#local-authentication). To return to the preview, set `DEV_AUTH_BYPASS=true` in `.env.local` and restart Vite.

### Local environment

`bun run db:setup` creates `.env.local` from `.env.example` in the repository root. It leaves an existing file untouched. To create just the environment file, run `bun run env:setup`. Keep private keys in `.env.local`, which Git ignores.

### Local authentication

By default, `bun run dev` uses a seeded admin account with provider access. It skips password sign-in and session verification. **Permission checks still apply.** The app checks provider access, client ownership and admin privileges on the server.

To test sign-in and manage accounts, run `bun run db:setup`, set `DEV_AUTH_BYPASS=false` in `.env.local` and restart Vite. Better Auth runs inside SvelteKit using the checkout’s PostgreSQL database.

| Local access | Email | Password |
|---|---|---|
| Provider + Admin | `admin@example.invalid` | `smalltalk-admin` |
| Provider | `provider@example.invalid` | `smalltalk-provider` |

Under **Admin → Users**, approve an email for registration or create a login directly. Choose **Provider** or **Provider + Admin**. Share the link and any credentials privately. No email is sent. Invited admins need [ownership confirmation](docs/sveltekit/03-authentication.md#invitation-and-registration).

Use **⋯** beside another user to [manage access](docs/auth/01-design.md#managing-users), set a password, sign them out or delete the account. Use disposable accounts for deletion tests. Setup recreates missing local seeds. The two demo addresses are reserved. See [local account recovery](docs/sveltekit/03-authentication.md#local-development) for older checkouts with an address conflict.

### How the commands work

```text
bun run db:setup
  ├── env:setup   Create .env.local from .env.example if missing
  ├── initdb      Initialize PostgreSQL in .postgres/data/ if needed
  ├── pg_ctl      Start PostgreSQL if stopped
  ├── db:migrate  Apply pending SQL migrations to the application database
  └── db:seed     Populate sample accounts and clients

bun run dev
  ├── pg_ctl      Start PostgreSQL if stopped
  └── vite        Start SvelteKit with the Workflow SDK and dashboard

bun run db:stop
  └── pg_ctl      Stop PostgreSQL, retaining all data
```

Both setup and development call `db:start` under the hood. On the first run, `initdb` creates the files PostgreSQL needs to store data. Then `pg_ctl` starts the server, and the script creates the `small_talk` database. On later runs, the script reuses that database.

Each checkout has its own private database in `.postgres/`. The app and workflow workers connect through a local socket, so they don’t need a shared network port.

### Workflow SDK and dashboard

`bun run dev` runs the app, workflow steps and Workflow SDK dashboard on the same SvelteKit server. No separate workflow command or port is needed.

- **Inspect runs** — Open **Admin → Workflows** in a new tab. The dashboard uses the app’s address followed by `/admin/workflows`, usually [localhost:5173/admin/workflows](http://localhost:5173/admin/workflows).
- **Find local data** — The SDK keeps run state in the gitignored `.workflow-data/` directory. Small Talk saves PDFs and extraction files separately in the [Outputs folder](#outputs-folder).
- **In production** — Vercel manages workflow execution and run state. **Admin → Workflows** opens the project's Workflows dashboard on Vercel.

### Live PDF extraction

If you add or change `AI_GATEWAY_API_KEY` while the server is running, restart it. Open a synthetic client’s **Chat** tab and send a message, upload a synthetic PDF from [Clients](http://localhost:5173/clients) or run a fixture from [Playground](http://localhost:5173/admin/playground). **Live runs incur AI Gateway charges**, including [background searches and summaries](docs/sveltekit/06-provider-reports.md#client-chat).

Hosted uploads require private Blob storage. See [provider reports](docs/sveltekit/06-provider-reports.md), [account deletion](docs/sveltekit/03-authentication.md#account-deletion) and [admin run history](docs/admin-extractions/01-design.md).

## Deploying to production

Production here means the hosted internal demo. **Use synthetic data only.** You’ll need a [GitHub](https://github.com/) repository containing this project, a [Neon](https://console.neon.tech/) account and a [Vercel](https://vercel.com/signup) account. Keep the deployment private to your team.

### 1. Create the database and first admin

1. In Neon, create a project. Choose the production branch and database, then enable [Neon Auth](https://neon.com/docs/auth/overview) with email and password. Keep public signup disabled while you configure access. Auth must create its user table before the migrations run.
2. In **Connect**, copy both the pooled and direct connection strings for that database. Save the Auth base URL from the same branch.
3. In Neon Auth, create a dedicated demo user you control. Copy its user UUID from the Auth user list. The seed grants that identity admin and provider access.
4. On your computer, install [Bun](https://bun.sh/) and Node.js 22.17+, clone the repository and run these commands from its root.

```sh
bun install
bun run env:setup
```

Set these two values in the gitignored `.env.local`. Check the branch and user ID before running the commands below. They write to Neon.

```dotenv
DATABASE_URL_UNPOOLED=your-direct-neon-connection-string
SEED_ADMIN_ID=your-managed-user-uuid
```

```sh
bun run db:migrate --hosted
bun run db:seed --hosted
```

For account creation, password changes, session revocation and account removal, grant trusted operators the separate [Neon Auth admin role](https://neon.com/docs/auth/guides/plugins/admin). A Small Talk admin can approve invitations without it.

The seed creates eight sample clients. It doesn’t set a password. See [first admin access](docs/sveltekit/03-authentication.md#hosted-administrator-access) if the managed user has no password.

### 2. Connect Vercel and private storage

1. [Import the Git repository](https://vercel.com/new) into Vercel. Select SvelteKit, keep the repository root as the project directory and use `bun install` and `bun run build`. Deploy once to get the stable production URL. Keep access restricted during setup.
2. In **Storage → Create Storage → Blob**, choose **Private**, name the store and select a region near the app. Use a dedicated store for production PDFs and extraction files.
3. [Connect the store to Production](docs/sveltekit/07-deployment.md#private-blob-storage) with a read-write token. The default OIDC connection alone leaves uploads and Playground unavailable because both check for `BLOB_READ_WRITE_TOKEN`.
4. Check that the Vercel team has AI Gateway credits and access to the [configured models](.env.example). Hosted calls use [Vercel OIDC](https://vercel.com/docs/ai-gateway/authentication-and-byok). The [Workflow SDK plugin](docs/sveltekit/07-deployment.md#workflow-deployment) builds and deploys workflows with SvelteKit. No separate deploy job is needed.

### 3. Configure the production environment

Under **Project Settings → Environment Variables**, select **Production** and verify these values.

| Variable | Value |
|---|---|
| `APP_URL` | Stable HTTPS origin for shared links, such as `https://your-project.vercel.app`. Defaults to the request origin. |
| `DATABASE_URL` | Pooled URL for the same Neon branch and database you migrated |
| `NEON_AUTH_BASE_URL` | Neon Auth base URL, including its full path |
| `BLOB_READ_WRITE_TOKEN` | Private store token, with this exact variable name and no prefix |

For [provider account deletion](docs/sveltekit/03-authentication.md#account-deletion) on branches without native self-service deletion, set `NEON_PROJECT_ID`, `NEON_BRANCH_ID` and a sensitive, project-scoped `NEON_AUTH_DELETE_KEY` in Production.

If you deploy under a different Vercel team, set `WORKFLOW_DASHBOARD_TEAM_SLUG` to the team slug from the Vercel dashboard URL for **Admin → Workflows** and **Storage**. For another private store, set `BLOB_DASHBOARD_STORE_ID` to its `store_` ID for **Admin → Storage**. For a different Neon project, set `NEON_PROJECT_ID` so **Admin → Database** opens its console.

Keep seed IDs and local sign-in settings off Vercel. The app uses the pooled connection. Neon’s integration can also supply a direct URL for maintenance. [Redeploy](https://vercel.com/docs/environment-variables/managing-environment-variables) so the production build picks up the changes.

### 4. Connect registration and verify the deployment

1. Add the production origin to Neon Auth’s trusted domains. Configure a [signed webhook](https://neon.com/docs/auth/guides/webhooks) at `https://your-project.vercel.app/api/auth/webhook` for `user.before_create` and `user.created`. Replace the example host with your production domain.
2. Ensure Neon can reach that endpoint through deployment protection. An unsigned POST must reach the app and return 401. Enable signup only after both events are configured. Confirm an unapproved address cannot register.
3. Sign in at `/login`. Confirm **Clients**, **Admin → Users** and **Admin → Playground** open. Approve a second test address under **Users** and check that it can register at `/register` without gaining admin access.
4. Upload a Labcorp sample for a synthetic client. Wait for processing, then open a result’s PDF citation. **This check incurs AI Gateway charges.**

### 5. Release database changes

Vercel builds the app without running SQL. Before merging a change that depends on a new schema, follow the [production migration checklist](docs/sveltekit/07-deployment.md#production-migrations) from the reviewed revision. Run `bun run db:migrate --hosted` and verify the migration records in Neon. Seed only during initial setup.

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
