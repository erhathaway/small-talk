# Authentication and provider invitations

[Neon Auth](https://neon.com/docs/auth/overview) runs Better Auth on deployments. Local development runs Better Auth inside SvelteKit when the shortcut is disabled. It owns credentials and sessions. Small Talk owns invitations, provider profiles, permissions, and client assignments.

See the [authentication design](../auth/01-design.md) for admin-created accounts, permission selection and local Better Auth.

## Database setup

Follow the [local setup](../../README.md#local-setup) from the repository root. Each checkout has a PostgreSQL 18 cluster under `.postgres/data/` and an owner-only socket directory under `.postgres/`. No system service, TCP port or Neon account is needed. The app and workflow workers use the same database. The server log is `.postgres/server.log`.

- `bun run db:setup` runs `env:setup`, `db:start`, `db:migrate` and `db:seed` in order. It is safe to repeat. Local migrations first create the [local Better Auth tables](../../db/local-identity.sql) that satisfies the same foreign keys as Neon Auth. Seeding adds an admin with eight sample clients and a separate provider. It never transfers existing clients.
- `bun run dev` starts the cluster if stopped. Quit Vite before `bun run db:stop`. Stop the cluster before moving the checkout. Keep its data and the matching `outputs/` directory together.
- After adding SQL, run `bun run db:migrate` on the running cluster, then `bun run db:pull` to refresh the committed definitions.
- To change roles, see [local development](#local-development). Use a hosted environment to test Neon webhooks.

## Hosted database setup

1. Configure `DATABASE_URL` for pooled Neon access, `DATABASE_URL_UNPOOLED` for direct maintenance and `NEON_AUTH_BASE_URL` for the same branch. Enable Neon Auth with email and password. Keep public signup disabled until the webhook is configured.
2. Run `bun run db:migrate --hosted` against that branch. Only the local runner creates a synthetic identity table. For direct introspection use `bun run db:pull --hosted`.
3. For the internal demo, provision a synthetic managed user, set `SEED_ADMIN_ID` to its UUID and run `bun run db:seed --hosted`. Optionally set `SEED_PROVIDER_ID` to a second managed user. The seed grants privileges to those existing IDs without creating credentials.

## Hosted administrator access

Start with [Deploying to production](../../README.md#deploying-to-production). A Neon console login and an application login are separate. If the seeded user already has an email and password, use them at `/login`. The seeded account owns the eight sample clients.

If the seeded identity has no usable password, the database operator can issue the first invitation on its behalf. Configure the signed webhook first. In the Neon SQL Editor, select the migrated production database and replace the sample address with an address controlled by the intended administrator.

```sql
INSERT INTO provider_invitations (email, invited_by)
SELECT lower(trim('operator@example.com')), user_id
FROM development_identities
WHERE role = 'admin'
RETURNING email;
```

Use a new address that has no Auth account. Confirm exactly one invitation was created. Register at `/register`, sign in and verify control of the account independently. Compare its UUID in Neon Auth with `accepted_by` on the invitation. Only after verifying both, replace the two placeholders below and run this grant. Expect exactly one returned ID.

```sql
INSERT INTO administrators (id)
SELECT accepted_by
FROM provider_invitations
WHERE email = lower(trim('operator@example.com'))
  AND accepted_by = 'replace-with-verified-user-uuid'::uuid
RETURNING id;
```

Reload the workspace. This second admin has a separate client list. Create a synthetic client for the upload check. The seeded clients stay with the original account.

A hosted admin approves an address under **Admin → Users** and shares the registration link. Set `APP_URL` to the hosted HTTPS origin. Local approvals stay in the local database and cannot authorize a hosted registration. Grant admin access only by verified managed user ID, never by an email match alone.

Every active user is a provider. An admin has an additional grant keyed to the same provider ID. Both land on **Clients** and see only their own clients. Admins can also manage invitations and inspect admin extraction runs. Removing the admin grant leaves the provider profile and its clients intact.

## Hosted configuration

Follow the [production environment checklist](../../README.md#3-configure-the-production-environment) and [private Blob connection steps](07-deployment.md#private-blob-storage). Keep production credentials out of preview and local development.

Set the pooled database URL and managed Auth base URL in Vercel. Allow the deployed origin in Neon Auth. Subscribe the HTTPS endpoint `/api/auth/webhook` to `user.before_create` and `user.created`. Confirm the endpoint is reachable by Neon and unsigned requests return 401 before enabling email signup. Keep verification disabled only for the internal synthetic demo. Confirm an unapproved registration fails before sharing the app.

## Local development

For everyday work, use a seeded identity to skip sign-in. Keep the same database queries and [authorization checks](02-routing.md#access-boundaries) in both modes.

The private settings belong in the root `.env.local`.

```dotenv
DEV_AUTH_BYPASS=true
DEV_AUTH_ROLE=admin
```

The local bypass defaults to `admin` when `DEV_AUTH_ROLE` is omitted. To test a provider without admin access, set `DEV_AUTH_ROLE=provider` and restart the server. Remove that override to restore the default. Setup preserves existing passwords and permission changes. If a seed’s role no longer matches its shortcut, disable the shortcut and sign in as an admin to restore the original permissions. Local setup recreates deleted seeds with the documented credentials.

The local database reserves each demo address for its original ID. If setup reports a conflict on an older checkout, another login may already own that address. Keep the database intact. Sign in with an existing admin and check the conflicting account under **Users**. If the replacement and its data are disposable, delete it and rerun `bun run db:setup`. Otherwise have the database owner move the replacement login to an unused development email while preserving its ID. Setup never transfers its permissions or clients.

- In `app/src/hooks.server.ts`, allow the shortcut only when [SvelteKit’s dev flag](https://svelte.dev/docs/kit/$app-env) is true, the server is bound to loopback, the request is local, and the bypass is enabled. Never rely on the Host header alone.
- Resolve the chosen synthetic account by its seeded ID. Reject invalid settings, missing accounts and mismatched permissions. Never select a development user from a cookie, request header or form.
- Set `event.locals.user` to the same identity shape in both modes. Resolve actual permissions from application records. Selecting the admin account grants only that account’s permissions.
- The dev server defaults to the shortcut and disables managed Auth. Set `DEV_AUTH_BYPASS=false` and restart Vite to sign in with the [local credentials](../../README.md#local-authentication). Setup keeps the signing secret in `.postgres/auth-secret` and preserves existing password hashes. All deployed environments, including previews and internal demos, ignore both settings. A failed session check never falls back to a seeded user.

To check isolation, try opening another provider’s client URL as an admin. The client must remain inaccessible. A provider without admin access must also be denied on admin routes and actions.

## Invitation and registration

1. An admin enters a provider’s email at `/admin/users`. Store one pending approval per normalized address. Use the same normalization for approval and registration. The demo sends no email and uses no personalized invitation link or token.
2. The provider opens `/register` and supplies their name, approved email, and password.
3. Locally the server checks approval before signup and consumes it using the returned identity. On deployments Neon Auth calls a [blocking `user.before_create` webhook](https://neon.com/docs/auth/guides/webhooks) on the deployed SvelteKit app over HTTPS. Verify the signature, restrict both events to the credential provider, and require a pending approval before allowing creation, including direct requests to Neon Auth. Reject invalid or unavailable checks. Leave the approval pending if registration fails.
4. When the signed `user.created` event arrives, lock the pending approval and create the provider profile keyed by the managed user ID. Mark the approval accepted by that ID in the same transaction. Retries for the same identity must be safe. A different identity cannot reuse the approval.
5. On sign-in, require the provider profile before opening the workspace. An approved address conveys no admin or developer privileges.

For an invited admin, independently verify who controls the registered account and compare its ID before choosing **Verify access** in **Admin → Users**. Use **Verify access** when the approval still exists. If signup finished after revocation, use **Restore provider access** only after checking the person and login ID independently. This issues a fresh provider approval. A separate promotion is required for admin access.

### Direct account creation

Sign in as an admin and select **Create account** in Users. Choose permissions, enter the email and password, then use **Copy login details** before closing the confirmation. The new user can sign in without resetting their password. Existing accounts keep their credentials and permissions. Replacing a pending invitation requires explicit confirmation.

Hosted direct creation, password changes, session revocation and user deletion through [Users](../auth/01-design.md#managing-users) require the operator to have the [Neon Auth admin role](https://neon.com/docs/auth/guides/plugins/admin). This broader role is never granted by the Small Talk permissions selector. Check hosted webhook behavior before distributing credentials. Public registration cannot claim an address reserved for direct creation. If creation fails, refresh Users and check for an identity before retrying or changing the pending request to an invitation.

### Troubleshooting direct creation

Neon calls the [signed webhook](https://neon.com/docs/auth/guides/webhooks) for admin-created credentials too. The server sends `SmallTalk/<request UUID>` as the user agent on the directory request. The signed event carries that value in `event_data.user_agent`. A matching pending direct request and email let Neon create the login. Only the authenticated admin action can bind the returned ID to that request and apply the selected permissions. A user agent alone proves no identity. The signed creation notification for this path receives an acknowledgement without taking the lock held by the initiating action.

If creation fails, check the operator’s Neon Auth role and the webhook deployment. An HTTP 200 from the blocking hook can carry `allowed: false`. Keep the directory request and callback on matching app versions. Test both creation methods with a disposable provider before distributing accounts.

## Email ownership

See [invitation and sign-in limitations](04-limitations.md#invitations-and-sign-in) for the risks of unverified addresses. Require verified email ownership before granting access outside the internal showcase, including for existing unverified accounts. See [Neon email verification](https://neon.com/docs/auth/guides/email-verification).

## Account deletion

A database operator can protect an existing provider by inserting its verified provider UUID into `protected_accounts`. Verify the email and UUID together on the target branch. The protection follows the identity through email and permission changes. It grants no additional privileges and never transfers to a new account by email.

The account page and admin menu omit deletion for protected providers. Both server actions check the database before calling Auth. The foreign key blocks a directory deletion even if a request bypasses the UI. There is no in-app override. The independent last-admin guard still applies to all administrators.

Use **Account → Manage account** from a real provider session. The server derives the identity from the verified session. The local shortcut is blocked. A sole administrator must first promote another provider. Deleting a dual-role account also removes administrator access.

By default the server sends the current password and managed session to [Better Auth self-service deletion](https://better-auth.com/docs/concepts/users-accounts#delete-user). This requires user deletion to be enabled on the Auth service. If the service requires email confirmation, the account remains until confirmation.

An authenticated 404 from `delete-user` can indicate that native deletion is disabled. This is independent of an operator’s directory role. For the management API path, create a [project-scoped key](https://neon.com/docs/manage/orgs-api) limited to this project. It carries broader project permissions than deleting a single user. Store it as a sensitive Vercel Production variable and redeploy. Test a wrong password first, then delete a disposable account and verify its invitation, login and provider record are gone.

For a branch without self-service deletion, set all three server variables `NEON_PROJECT_ID`, `NEON_BRANCH_ID` and `NEON_AUTH_DELETE_KEY` for the same database and Auth directory. Use a project-scoped credential authorized for [Delete auth user](https://neon.com/docs/reference/api/auth/delete-branch-neon-auth-user). Keep the key private. Before contacting the management API, the app matches the configured project and branch against the active database connection. A missing or mismatched setting blocks deletion. A rejected password leaves the current session intact. The app confirms the password by signing in with the provider's directory email, compares the returned user ID with the active session, then requests deletion for that ID only.

The server checks that the directory row has disappeared before reporting success. PostgreSQL cascades remove owned application data. See [private file cleanup](06-provider-reports.md#removal).
