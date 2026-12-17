# Authentication and provider accounts

Small Talk needs two ways to onboard a provider. An admin can approve an email address and let the provider register, or create an account with an email and password to share directly.

This design covers the internal demo with synthetic data. The [setup guide](../sveltekit/03-authentication.md) describes the working local and hosted configuration. The [hosting decision](../04-decisions.md#provider-workspace) is to self-host Better Auth only in local development and keep managed Neon Auth on all deployments.

## 1. Admin → Users

Use **Users** as the page title. Offer two options above a shared account history.

| | Invite by email | Create account |
|---|---|---|
| Admin enters | Email and permissions | Email, password and permissions |
| Provider opens | Registration page | Sign-in page |
| Password chosen by | Provider | Admin or their password manager |
| Admin shares | Registration link | Sign-in link and credentials |
| Initial status | Pending | Ready once the identity and provider profile exist |

Neither flow sends an invitation email. The admin shares the details directly. Keep the existing email search and status filters so an admin can check whether an address is pending or registered.

### Create account

```text
Email
┌─────────────────────────────────────┐
│ provider@example.com                │
└─────────────────────────────────────┘

Password
┌─────────────────────────────────────┐
│ ••••••••••••••••••       Show  Copy │
└─────────────────────────────────────┘

Permissions

◉ Provider
  Manage clients and review lab results.

○ Provider + Admin
  Everything above, plus user management
  and administrative tools.

                      [Create account]
```

- Default to **Provider**. Make the additional privileges of **Provider + Admin** explicit.
- Use the existing email and password validation. Allow password managers to fill the field with `autocomplete="new-password"`. Leave password generation to the password manager.
- Allow the admin to show, hide and copy the password. If the identity service requires a display name, derive a default from the email so the form needs only two text fields.
- Keep the admin signed in as themselves. The new provider can use the supplied password without a mandatory reset. Any required email verification still applies.

### Sharing login details

On success, offer **Copy login details** with the hosted sign-in URL, email and password. Share through a private channel. Keep the password available only during that interaction, using the value the admin entered in the browser. Clear it when the confirmation closes or the admin leaves the page.

Send the password to the authentication service for hashing. Never return it in SvelteKit action data or save it in application tables, audit records, logs, URLs, browser storage or account history. The admin cannot retrieve it later.

## 2. Permissions and identity

Every active user is a provider. **Provider + Admin** adds an administrator grant to the same provider ID. Both roles land on **Clients** and can access only their own clients and reports. Admins also have access to Users, Playground and the infrastructure shortcuts. See the [domain model](../02-domain-model.md).

For both onboarding methods, the server checks the acting admin’s permissions and validates the requested role. For invitations, store the requested permissions with the approval. A registrant cannot choose or change them. An unverified email match alone must never grant admin access. For an invitation, check the registered account ID with the intended person independently and choose **Verify access** in Users. For direct creation, bind the grant to the ID returned by the admin API.

Small Talk administrator access and the [Neon Auth admin role](https://neon.com/docs/auth/guides/plugins/admin) are separate permissions. Neon’s role includes session management, password changes and impersonation. Selecting **Provider + Admin** grants application permissions only. For Neon’s Admin API, explicitly authorize the trusted operators who need its broader privileges.

## 3. Account creation and history

```text
Admin → Create account
    │
    ▼
SvelteKit form action
    ├── Verify the acting administrator
    ├── Validate the email, password and permissions with Zod
    └── Check for an existing account or invitation
    │
    ▼
Better Auth creates the identity and handles the password
    │
    ▼
Small Talk domain operation
    ├── Ensure the provider profile exists
    ├── Apply the approved application permissions
    └── Record who created the account and how
    │
    ▼
Account ready → Copy login details
```

With managed Neon Auth, use the [Admin plugin’s create-user operation](https://better-auth.com/docs/plugins/admin) through the server. Local SvelteKit sends the same requests to the embedded Better Auth handler with the signed-in operator’s session. Authorize that ID only for the current management request. Keep application permissions and database queries in the domain operation.

Reuse the identity, `providers`, `administrators`, `provider_invitations` and `access_audit` records. Store the creation method in `created_by_admin` and permission selection in `requested_admin`. PostgreSQL triggers record the acting admin and resulting grant without handling any password.

- **Existing account** — Never overwrite its password or change its permissions through account creation.
- **Pending invitation** — Show the existing approval. Require an explicit choice before converting it to an admin-created account.
- **Partial failure** — If the identity exists but profile creation fails, show that access is pending. A retry must reconcile the same verified identity without creating another user or silently granting privileges.
- **Repeated events** — Keep profile creation and invitation acceptance idempotent. Acknowledge [direct creation callbacks](../sveltekit/03-authentication.md#troubleshooting-direct-creation) without granting access. The initiating admin action binds the ID returned by Neon.

### Managing users

**Admin → Users** lists directory accounts and pending invitations, including seeded providers. Registration is complete when a provider profile exists. The current account is labeled **You**. Use **Account** for self-deletion. Only a signed-in administrator can manage other accounts.

| Action | Effect |
|---|---|
| Verify access | Check ownership and the account ID independently. Grant the requested permissions once. |
| Restore provider access | Verify an email and password login that has neither approval nor profile. Issue a fresh provider approval for that ID. |
| Make admin | Grant Small Talk administration to the selected provider. Verify the person’s identity before promoting them. |
| Remove admin access | Keep the provider profile, clients and reports. The next request uses the updated permissions. |
| Set password | Enter a replacement password and share privately. No change at next login is required. Revoke existing sessions after the update. |
| Revoke sessions | Sign out all devices while preserving the current password. |
| Revoke invitation | Cancel the selected request before a profile is granted. Any existing login stays in the directory without provider access. A later invitation gets a new ID. |
| Delete user | Type `DELETE` to remove the login and cascade the provider’s data. Queue the matching private files for cleanup. |

The final administrator cannot be removed. A PostgreSQL trigger serializes removals, including cascades from self-deletion. Admin grants consume the original permission request so replaying an old confirmation cannot undo a demotion. Changes to Small Talk permissions leave the separate Neon Auth role untouched. When removing an operator’s privileges, also check that role in Neon.

The server binds account changes to the ID and email displayed. A replacement must match the pending request ID. If it has been revoked, refresh Users and create a new request deliberately. The database keeps the issuer’s ID across demotion. Before sending a directory command, the server rechecks the operator’s grant and holds a shared lock until Auth responds. A demotion that commits first prevents dispatch. Only one admin-initiated account deletion or demotion can start at a time, so two admins cannot each hold the permission lock needed to delete the other. Local Auth also limits database lock waits to four seconds. For an explicit rejection from Auth, restore the prior invitation only when the same reservation is still pending and no identity exists. After a timeout, check the directory before retrying. If sign-out is unconfirmed, the audit records `sessions_unconfirmed`. Retry **Revoke sessions** even if the password change succeeded.

Application triggers record the signed-in operator for permission changes and confirmations. Auth runs on a separate database connection. For directory actions, the server records successful operations in `access_audit` with the operator and target IDs. Invitation cancellation keeps the request ID after the address is removed. An audit failure is reported separately. It cannot prevent session revocation or private file cleanup. If the deletion response is lost, check the directory and distinguish an unconfirmed deletion from a confirmed deletion with pending file cleanup. Never log a password, token or request body.

## 4. Local authentication

Keep `DEV_AUTH_BYPASS=true` as the local default. It selects a seeded identity and skips password and session checks. Provider authorization, admin permissions and client ownership checks still run.

Use `DEV_AUTH_BYPASS=false` to run [Better Auth inside SvelteKit](https://www.better-auth.com/docs/integrations/svelte-kit) against [local PostgreSQL](https://www.better-auth.com/docs/adapters/postgresql). It needs no separate authentication server or Docker container.

| Feature | Local bypass | Authenticated development | Production |
|---|---|---|---|
| Database | Local PostgreSQL | Local PostgreSQL | Neon PostgreSQL |
| Identity | Seeded account | Better Auth | Managed Neon Auth |
| Password and session checks | Skipped | Enforced | Enforced |
| Application permissions | Enforced | Enforced | Enforced |
| Storage | Local filesystem | Local filesystem | Private Vercel Blob |

### Development bootstrap

Include local authentication in the standard setup even when the bypass is enabled. Switching modes should require only a flag change and a dev server restart.

1. `bun run db:setup` prepares the local environment and starts PostgreSQL. Create a checkout-specific auth secret if missing and preserve it across setup runs.
2. Prepare the local Better Auth schema before applying application migrations that reference user IDs. Upgrade the [minimal local identity table](../../db/local-identity.sql) without losing existing user IDs, client ownership, audit relationships or deletion cascades.
3. Give the two existing seeded identities their [local credentials](#local-demo-credentials). Repeating setup must preserve existing passwords, user IDs and grants.
4. `bun run dev` serves the app and local authentication in one SvelteKit process. With the bypass enabled, resolve the selected seeded identity. With it disabled, require a local Better Auth session for protected routes.

The [setup guide](../sveltekit/03-authentication.md#local-development) explains how to switch modes.

### Keep the bypass removable

The bypass is a shortcut for previewing the workspace as one of the two seeded users. `DEV_AUTH_ROLE` selects `admin` or `provider`. The request cannot supply an arbitrary user ID. To create or manage accounts, sign in with a real session. Testing an additional provider means signing in as that provider.

```text
Incoming request
    │
    ├── Local bypass enabled → Resolve the selected seed ID
    └── Otherwise            → Verify the session and resolve the user ID
                                      │
                      Both paths use the same user lookup
                                      │
                      Check permissions and client ownership
```

Keep the choice of identity in the server request handler. Load the actual provider profile and admin grant from the database. A missing seed or invalid session must never select a different account. Keep session requirements for account management at the server boundary. Domain operations receive the same identity regardless of how the user signed in.

For example, to check whether a provider can see the Admin sidebar, use the provider seed. To check whether a new provider can use an admin-set password, disable the shortcut, sign in as the seeded admin, create the provider, then sign in as that provider in a separate browser session.

### Retiring the bypass

If the shortcut is retired, first default `DEV_AUTH_BYPASS` to `false` and verify both seeded logins on fresh and existing checkouts. Then remove the seeded identity resolver, the bypass flags and any configuration used only by the shortcut. Keep the seed accounts, credentials, role checks and client ownership rules intact.

A possible replacement is a pair of development-only sign-in buttons. Each would run the normal Better Auth sign-in flow for a fixed seed and establish a real session. This would keep sign-in convenient without allowing someone to assume an arbitrary account.

### Local demo credentials

Use the existing seed emails and the password pattern `smalltalk-<role>` for authenticated local development.

| Access | Email | Initial password |
|---|---|---|
| Provider + Admin | `admin@example.invalid` | `smalltalk-admin` |
| Provider | `provider@example.invalid` | `smalltalk-provider` |

These public test credentials belong only on the loopback development server. Have local Better Auth hash each password. Never provision these credentials in Neon Auth, previews or production.

## 5. Where Better Auth runs

```text
SvelteKit
    ├── Local bypass → Seeded identity
    ├── Authenticated development → Better Auth → Local PostgreSQL
    └── Production and previews → Managed Neon Auth → Neon PostgreSQL

All three use the same authorization checks, domain operations and UI.
```

Keep local credentials and sessions in the checkout. Production and preview deployments use Neon Auth for passwords and sessions and retain the signed registration webhooks. The local setup never migrates hosted identities or requires Neon credentials. Both authentication paths resolve the same application identity before checking permissions.

## 6. MVP limits and checks

The admin knows the initial password and the provider can keep it. Use a different account per person. Revisit this policy before handling real client data. Defer self-service password recovery, account suspension, impersonation, bulk creation and MFA for the internal demo.

Check both onboarding methods with both permission levels. Verify that the creator’s session stays active, a provider can sign in again with the original password, duplicate submissions preserve the existing account, and an ordinary provider cannot grant access. Confirm that admins cannot open another provider’s reports and that passwords never appear in history or action responses.

See [open questions](../05-open-questions.md#7-admin-and-provider-permissions) for the remaining decisions.
