# SvelteKit limitations

These limits apply to the [authentication design](03-authentication.md) for the internal showcase. See [MVP limitations](../03-limitations.md) for product scope and data handling.

## Local development

- **The sign-in shortcut skips session testing.** A seeded provider or admin exercises normal permission checks. Disable the bypass to test registration, sign-in, sign-out, and session expiry.
- **Local changes can affect the shared demo.** Seeded accounts use the same Neon database as the internal deployment. Use synthetic records and expect edits and deletions to persist.
- **The shortcut is local only.** It requires an explicitly enabled, loopback-only development server. Every deployment requires a real session for protected routes.

## Invitations and sign-in

- **Manual administrator grants.** The seeded admin has no password. A database operator must grant [hosted administrator access](03-authentication.md#hosted-administrator-access) to an individual account.
- **An approved address is unverified.** Anyone who knows a pending address can register first. Require verified ownership for new and existing accounts before granting external access.
- **No email delivery or MFA.** Providers need the registration URL and approved address from the admin. They sign in with a password and cannot request a reset by email.
- **Registration depends on the deployed webhook.** If Neon cannot reach the approval endpoint or the app cannot validate the request, registration stops. This also applies when testing real registration locally. Local edits to the webhook handler do not affect that test until deployed.
- **Account creation and provider access can get out of sync.** If Neon creates the account but the profile transaction fails, the user cannot enter the workspace. The [recovery process](../05-open-questions.md#7-admin-and-provider-permissions) remains open.
