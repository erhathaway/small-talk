# Production deployment

Use the [first deployment checklist](#first-deployment) for the hosted synthetic demo. Vercel builds the app and its workflows from `main`. Keep automatic preview deployments disabled for this project. A pull request can run database checks on GitHub without creating a Vercel deployment or a Neon branch.

## First deployment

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

The seed creates eight sample clients. It doesn’t set a password. See [first admin access](03-authentication.md#hosted-administrator-access) if the managed user has no password.

### 2. Connect Vercel and private storage

1. [Import the Git repository](https://vercel.com/new) into Vercel. Select SvelteKit, keep the repository root as the project directory and use `bun install` and `bun run build`. Deploy once to get the stable production URL. Keep access restricted during setup.
2. In **Storage → Create Storage → Blob**, choose **Private**, name the store and select a region near the app. Use a dedicated store for production PDFs and extraction files.
3. [Connect the store to Production](#private-blob-storage) with a read-write token. The default OIDC connection alone leaves uploads and Playground unavailable because both check for `BLOB_READ_WRITE_TOKEN`.
4. Check that the Vercel team has AI Gateway credits and access to the [configured models](../../.env.example). Hosted calls use [Vercel OIDC](https://vercel.com/docs/ai-gateway/authentication-and-byok). The [Workflow SDK plugin](#workflow-deployment) builds and deploys workflows with SvelteKit. No separate deploy job is needed.

### 3. Configure the production environment

Under **Project Settings → Environment Variables**, select **Production** and verify these values.

| Variable | Value |
|---|---|
| `APP_URL` | Stable HTTPS origin for shared links, such as `https://your-project.vercel.app`. Defaults to the request origin. |
| `DATABASE_URL` | Pooled URL for the same Neon branch and database you migrated |
| `NEON_AUTH_BASE_URL` | Neon Auth base URL, including its full path |
| `BLOB_READ_WRITE_TOKEN` | Private store token, with this exact variable name and no prefix |

For [provider account deletion](03-authentication.md#account-deletion) on branches without native self-service deletion, set `NEON_PROJECT_ID`, `NEON_BRANCH_ID` and a sensitive, project-scoped `NEON_AUTH_DELETE_KEY` in Production.

If you deploy under a different Vercel team, set `WORKFLOW_DASHBOARD_TEAM_SLUG` to the team slug from the Vercel dashboard URL for **Admin → Workflows** and **Storage**. For another private store, set `BLOB_DASHBOARD_STORE_ID` to its `store_` ID for **Admin → Storage**. For a different Neon project, set `NEON_PROJECT_ID` so **Admin → Database** opens its console.

Keep seed IDs and local sign-in settings off Vercel. The app uses the pooled connection. Neon’s integration can also supply a direct URL for maintenance. [Redeploy](https://vercel.com/docs/environment-variables/managing-environment-variables) so the production build picks up the changes.

### 4. Connect registration and verify the deployment

1. Add the production origin to Neon Auth’s trusted domains. Configure a [signed webhook](https://neon.com/docs/auth/guides/webhooks) at `https://your-project.vercel.app/api/auth/webhook` for `user.before_create` and `user.created`. Replace the example host with your production domain.
2. Ensure Neon can reach that endpoint through deployment protection. An unsigned POST must reach the app and return 401. Enable signup only after both events are configured. Confirm an unapproved address cannot register.
3. Sign in at `/login`. Confirm **Clients**, **Admin → Users** and **Admin → Playground** open. Approve a second test address under **Users** and check that it can register at `/register` without gaining admin access.
4. Upload a Labcorp sample for a synthetic client. Wait for processing, then open a result’s PDF citation. **This check incurs AI Gateway charges.**

### 5. Release database changes

Vercel builds the app without running SQL. Before merging a change that depends on a new schema, follow the [production migration checklist](#production-migrations) from the reviewed revision. Run `bun run db:migrate --hosted` and verify the migration records in Neon. Seed only during initial setup.

## Private Blob storage

1. Open the Vercel project’s **Storage** tab. Reuse its [private store](https://vercel.com/docs/vercel-blob/private-storage) if one exists. Otherwise choose **Create Storage → Blob → Continue**, set **Private**, name it and pick a region near the app. Keep the same store across releases so existing reports remain accessible.
2. Connect the store to the Small Talk project. Select **Production** only and enable **Add a read-write token env var to this connection**. Leave the variable prefix empty.
3. Check **Settings → Environment Variables** for `BLOB_READ_WRITE_TOKEN` in Production. Vercel’s [default Blob connection](https://vercel.com/docs/vercel-blob) uses OIDC. Small Talk explicitly checks the token before accepting a PDF or opening Playground, so `BLOB_STORE_ID` alone is insufficient. For an existing connection, review the store and environment scope before adding the token.
4. Check the [production variables](#3-configure-the-production-environment), then redeploy. Sign in as an admin and open **Playground**. To verify writes and reads, process one synthetic sample and open the original PDF from a result. This incurs AI Gateway charges.

**Admin → Storage** opens the team’s Blob dashboard for the private store. Check the Dashboard URL with `vercel storage inspect your-private-store`. Set `BLOB_DASHBOARD_STORE_ID` to the store ID when using a different token-only store. This changes only the link.

For an unconnected store, the [Vercel CLI](https://vercel.com/docs/cli/storage) can make the connection instead. From the repository root, select the existing team and project. Replace `your-private-store` with the store name and check the dry run before connecting.

```sh
bunx vercel@latest login
bunx vercel@latest link
bunx vercel@latest storage connect your-private-store --environment production --auth token --add-rw-token --dry-run
bunx vercel@latest storage connect your-private-store --environment production --auth token --add-rw-token
```

## Account management checks

After a release that changes authentication or database triggers, [verify both onboarding paths and account deletion](03-authentication.md#troubleshooting-direct-creation). A directory operator needs both Small Talk admin access and the Neon Auth admin role. Keep ordinary providers on the directory’s user role.

If the management API returns 500 during deletion, check the migration ledger for `0009_auth_deletion_triggers.sql`. Auth uses a different database role and search path. The application’s deletion triggers run as their owner with a fixed schema search path. Keep `public` writable only by trusted schema owners. Do not grant Auth broad application table access. The migration dry run exercises a restricted identity deleting a provider with a client, report and correction, and checks that private file cleanup is queued.

## Workflow deployment

The [SvelteKit plugin](../../vite.config.ts) scans `workflow/` and generates Workflow SDK endpoints under `app/src/routes/.well-known/workflow/` during the app build. Leave the generated routes out of Git. [Vercel runs the workflows](https://workflow-sdk.dev/docs/deploying) with the same deployment. No separate GitHub Action, worker server or workflow deployment command is needed.

Look for **Compiled workflows** in the production build log. To check actual execution, open **Admin → Workflows** and inspect the run started from Playground. A successful build alone cannot verify Blob access, AI Gateway credits or the database schema.

The dashboard shows run history for the selected environment. Local runs stay in the checkout. To check production without starting a paid run, sign in with `vercel login` and use the Workflow CLI from the repository root. Substitute the team slug and project name for a different deployment.

```sh
bunx --no-install workflow inspect runs --backend vercel --team ethans-projects-22d3b674 --project small-talk --env production
```

If an expected run is missing, check the environment filter and Vercel’s system environment variable setting. The [Vercel backend](https://workflow-sdk.dev/docs/worlds/vercel) uses `VERCEL_DEPLOYMENT_ID` during build and execution. Redeploy after enabling system variables.

### Verify the deployed queue before promotion

For a manual release, start from a clean, reviewed checkout linked to the correct project. Run `vercel deploy --prod --skip-domain --archive=tgz` to stage a production build while the current domain keeps serving traffic. The archive option uploads the source as one compressed file. Wait for **Ready**.

Use the immutable deployment ID from Vercel for the exact build under test. This includes staged production builds created with `--prod --skip-domain`. The local CLI needs the ID explicitly to route its probe. The [SDK health check](https://workflow-sdk.dev/docs/api-reference/workflow-runtime/health-check) sends a queue message and waits for the deployed handler. It reads no reports and makes no model calls.

```sh
VERCEL_DEPLOYMENT_ID=dpl_replace_me VERCEL_REGION=iad1 bunx --no-install workflow health --backend vercel --team ethans-projects-22d3b674 --project small-talk --env production --json
```

Use the actual function region if different. Require `allHealthy: true`. If the probe times out, inspect runtime logs for `POST /.well-known/workflow/v1/flow` on that deployment. An HTTP 500 while loading a module can prevent a workflow from appearing in the dashboard. Check the server logs for the upload request as well. A failed extraction version with no execution ID means the app never recorded a successful start. Keep the original PDF and use **Reprocess** once the issue is resolved.

If the handler loads but logs `this.handler.onConnect is not a function`, check the HTTP client packaged with the workflow. The server bundle resolves `undici` from the project root. Pin it to the version required by `@workflow/world-vercel` in the root manifest. Blob can keep its own compatible version. Check both after dependency updates and repeat the health check.

Once healthy, use `vercel promote dpl_replace_me` with the same deployment ID. Confirm the production domain points to it. Run a synthetic A1c sample through the app with three readers. Expect six readings across two pages. Check the saved results after reloading and confirm the run completed under **Workflows → Production**. This test uses AI Gateway credits. CLI runs appear in Vercel, while Playground lists only runs launched through Playground.

### Check PDF.js packaging

Node on Vercel can reject CommonJS `require()` of an ES module even when development accepts it. Load the PDF.js reader through an ES import and use a literal dynamic import for its worker in [page.ts](../../workflow/extract-lab-results-from-pdf/page.ts). The workflow bundler can remove a static worker import used only for its side effects. Import `@napi-rs/canvas` directly so Vercel includes the platform binary. The [local fixture builder](../../scripts/fixtures/build-workflow.ts) leaves PDF.js and canvas for Bun to load at runtime. The default standalone CLI tries to bundle the native binary as JavaScript.

To test from a clean checkout with dependencies installed, run

```sh
bun test scripts/fixtures/page.test.ts
VERCEL_DEPLOYMENT_ID=dpl_localbuild VERCEL_ENV=production bun run build
node --no-experimental-require-module --input-type=module -e 'await import("./.svelte-kit/output/server/entries/endpoints/.well-known/workflow/v1/flow/_server.js")'
find .vercel/output/functions/.well-known/workflow/v1/flow.func \( -name pdf.worker.mjs -o -name 'skia*.node' \)
```

The local placeholder enables Vercel packaging for this build only. Expect a successful module import and both the worker and native canvas files under the flow function. Verify actual execution against the staged deployment before moving the production domain. Direct CLI deployments can diverge from Git. Bring the tested fixes into `main` before another Git deployment.

## Production migrations

A [Neon integration](https://neon.com/docs/guides/vercel-overview) can manage connection variables and optional preview branches. For an existing Neon project, use [Link Existing Neon Account](https://neon.com/docs/guides/neon-managed-vercel-integration) with access limited to the Small Talk project or keep the manual connection. Verify the project, branch and database before replacing any URLs. Leave the optional development branch disabled. Disabling Vercel previews prevents preview deployments from creating Neon branches. The integration does not run the repository’s handwritten SQL.

1. Review the exact release revision. Make schema changes compatible with the app still serving requests. Add new columns first, switch readers and writers in a later release, then remove unused columns after older workflows finish.
2. Check that the pooled `DATABASE_URL` on Vercel and the direct `DATABASE_URL_UNPOOLED` used for maintenance point to the same production database. Keep the direct URL in the operator’s ignored `.env.local`. Never expose it to PR jobs.
3. Before merging code that needs the new schema, run `bun run db:migrate --hosted` from that reviewed revision. Stop on failure. The [runner](../../scripts/migrate.ts) locks concurrent migration runs, verifies checksums and applies pending files in a single transaction. Add a new numbered file for corrections. Never edit an applied migration or repeat the initial seed as part of a release.
4. In the Neon SQL Editor, select the production branch and database and run the query below. Compare every name and checksum with the release’s [migration files](../../migrations/). A missing row means the runner has no record of applying that file.

```sql
SELECT name, checksum, applied_at
FROM public.schema_migrations
ORDER BY name;
```

## Required PR migration check

The [GitHub Actions workflow](../../.github/workflows/migrations.yml) runs **Migration dry run** on every PR targeting `main`. Require that exact check from GitHub Actions in a [branch ruleset](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) with the branch up to date. Keep the job unconditional, including for documentation changes. It needs read-only repository access and no production secrets.

Use a trusted base revision because its setup scripts execute locally. From the repository root with Bun and PostgreSQL 18 tools on your path, run

```sh
git fetch origin main
bun run db:check-migrations origin/main
```

The [check](../../scripts/check-migrations.ts) creates a private temporary directory for each run. It installs dependencies from each revision’s lockfile without running the UI build hook.

1. Seed the base revision with `db:setup`. Save the account IDs, client IDs, names and ownership.
2. Replace the database scripts and migration files with the proposed revision, keeping the seeded cluster. Run `db:migrate` twice. Compare filenames and SHA-256 checksums, confirm application timestamps stay unchanged on the second run and verify the original records.
3. Start a second cluster from scratch and run `db:setup` with the proposed revision. Check the full migration history again.

A failure blocks the merge. The temporary clusters are discarded. The dry run uses the local Better Auth schema and synthetic data. Production data and managed Neon Auth permissions still need separate verification.

**Production automation option.** A separate push-to-main job can race [Vercel’s automatic promotion](https://vercel.com/docs/deployments/promoting-a-deployment). To automate production safely, stage the deployment without assigning production domains, run the hosted migration from the same trusted commit, and promote that exact deployment only on success. Serialize releases and keep the previous deployment serving on failure. Rolling back the app does not undo SQL.
