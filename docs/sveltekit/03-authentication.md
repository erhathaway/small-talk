# Authentication and provider invitations

[Neon Auth](https://neon.com/docs/auth/overview) runs Better Auth for Small Talk. It owns credentials and sessions. Small Talk owns invitations, provider profiles, permissions, and client assignments.

## Database setup

1. Copy `.env.example` to `.env.local` if absent. Set `DATABASE_URL` to the pooled Neon connection, `DATABASE_URL_UNPOOLED` to the direct connection, and `NEON_AUTH_BASE_URL` to the managed Auth URL for the same branch.
2. For a fresh database, enable Neon Auth with email and password. Disable public signup until the webhook is configured. Run `bun run db:migrate` from the root. After schema changes, run `bun run db:pull` to refresh the committed TypeScript definitions.
3. For initial seeding only, provision two distinct synthetic users through Neon Auth. Put their UUIDs in `SEED_PROVIDER_ID` and `SEED_ADMIN_ID` respectively. Run `bun run db:seed` to grant application permissions and add eight synthetic clients to the development provider. Rerun with the same IDs to add missing sample clients without overwriting existing records.
4. Choose a local identity below and run `bun run dev`. Visit [the workspace](http://localhost:5173). Restart after changing roles.

## Inviting a provider from local development

Use `DEV_AUTH_BYPASS=true` and `DEV_AUTH_ROLE=admin`, then restart the dev server. Set `APP_URL` to the hosted HTTPS origin before starting the server. Open [invitations](http://localhost:5173/admin/invitations), enter a synthetic email and select **Approve email**. Use **Copy link** to share the registration page directly. The same link works for every approved address. The internal demo uses [small-talk-ten.vercel.app](https://small-talk-ten.vercel.app/register).

Search the history by email or filter by **Pending** and **Registered**. Dates use UTC. Refresh after a provider registers to see the updated status. Repeated submissions leave the original approval intact.

The seeded admin has no password. While the shortcut is active, local sign-in and registration redirect back to the selected workspace. Disable it to test those forms locally.

## Hosted administrator access

Use the local administrator to approve the first administrator’s provider registration. After the intended person registers and confirms control of the account, match the accepted invitation to the provider’s managed user ID. A database operator grants administrator access by adding that same ID to `administrators`. Never grant this role from an email match alone.

The server checks both roles on each request. Accounts with both roles land in **Admin** and can switch to **Clients** in the sidebar. The provider workspace only includes clients assigned to that provider. Administrator access grants no additional client access or developer diagnostics.

## Hosted configuration

Set the pooled database URL and managed Auth base URL in Vercel. Allow the deployed origin in Neon Auth. Subscribe the HTTPS endpoint `/api/auth/webhook` to `user.before_create` and `user.created`. Confirm the endpoint is reachable by Neon and unsigned requests return 401 before enabling email signup. Keep verification disabled only for the internal synthetic demo. Confirm an unapproved registration fails before sharing the app.

## Local development

For everyday work, use a seeded identity to skip sign-in. Keep the same database queries and [authorization checks](02-routing.md#access-boundaries) in both modes.

The private settings belong in the root `.env.local`.

```dotenv
DEV_AUTH_BYPASS=true
DEV_AUTH_ROLE=provider
```

- In `app/src/hooks.server.ts`, allow the shortcut only when [SvelteKit’s dev flag](https://svelte.dev/docs/kit/$app-env) is true, the server is bound to loopback, the request is local, and the bypass is explicitly enabled. Never rely on the Host header alone.
- Map `provider` and `admin` to fixed synthetic accounts provisioned through Neon Auth. Seed their application records and synthetic clients separately. Reject an unknown selection or missing account. Never take the identity or role from request parameters, headers, or cookies.
- Set `event.locals.user` to the same identity shape in both modes. Resolve actual permissions from application records. Selecting the admin account grants only that account’s permissions.
- With the bypass off or unset, verify the Neon Auth session. All deployed environments, including previews and internal demos, ignore both settings. A failed session check never falls back to a seeded user.

To test provider access, open an assigned client, then try a direct link to another provider’s report and a request to an admin action. Both unauthorized requests must fail. Switch to the admin account to test invitations. Disable the bypass to exercise registration and sign-in.

## Invitation and registration

1. An admin enters a provider’s email at `/admin/invitations`. Store one pending approval per normalized address. Use the same normalization for approval and registration. The demo sends no email and uses no personalized invitation link or token.
2. The provider opens `/register` and supplies their name, approved email, and password.
3. Neon Auth calls a [blocking `user.before_create` webhook](https://neon.com/docs/auth/guides/webhooks) on the deployed SvelteKit app over HTTPS. Verify the signature, restrict both events to the credential provider, and require a pending approval before allowing creation, including direct requests to Neon Auth. Reject invalid or unavailable checks. Leave the approval pending if registration fails.
4. When the signed `user.created` event arrives, lock the pending approval and create the provider profile keyed by the managed user ID. Mark the approval accepted by that ID in the same transaction. Retries for the same identity must be safe. A different identity cannot reuse the approval.
5. On sign-in, require the provider profile before opening the workspace. An approved address conveys no admin or developer privileges.

Local registration against Neon uses the deployed webhook. Everyday work with seeded accounts requires no local tunnel.

## Email ownership

See [invitation and sign-in limitations](04-limitations.md#invitations-and-sign-in) for the risks of unverified addresses. Require verified email ownership before granting access outside the internal showcase, including for existing unverified accounts. See [Neon email verification](https://neon.com/docs/auth/guides/email-verification).

## Account deletion

Use **Account → Manage account** from a real provider session. The server derives the identity from the verified session. The local shortcut is blocked. Deleting a dual-role account also removes administrator access.

By default the server sends the current password and managed session to [Better Auth self-service deletion](https://better-auth.com/docs/concepts/users-accounts#delete-user). This requires user deletion to be enabled on the Auth service. If the service requires email confirmation, the account remains until confirmation.

For a branch without self-service deletion, set all three server variables `NEON_PROJECT_ID`, `NEON_BRANCH_ID` and `NEON_AUTH_DELETE_KEY` for the same database and Auth directory. Use a project-scoped credential authorized for [Delete auth user](https://neon.com/docs/reference/api/auth/delete-branch-neon-auth-user). Keep the key private. Before contacting the management API, the app matches the configured project and branch against the active database connection. A missing or mismatched setting blocks deletion. A rejected password leaves the current session intact. The app confirms the password by signing in with the provider's directory email, compares the returned user ID with the active session, then requests deletion for that ID only.

The server checks that the directory row has disappeared before reporting success. PostgreSQL cascades remove owned application data. See [private file cleanup](06-provider-reports.md#removal).
