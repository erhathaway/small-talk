# SvelteKit limitations

These limits apply to the [authentication design](03-authentication.md) for the internal showcase. See [MVP limitations](../03-limitations.md) for product scope and data handling.

## Local development

- **Local sessions are synthetic.** Seeded accounts exercise normal permission checks. Use a hosted environment to test registration, sign-in, sign-out and session expiry.
- **Each checkout has separate data.** Local approvals, edits and deletions stay in the checkout. Live extraction still calls AI Gateway and incurs charges.
- **The shortcut is local only.** It requires a loopback-only development server. Every deployment requires a real session for protected routes.

## Invitations and sign-in

- **Manual administrator grants.** A database operator grants [hosted administrator access](03-authentication.md#hosted-administrator-access) to an individual account.
- **An approved address is unverified.** Anyone who knows a pending address can register first. Require verified ownership for new and existing accounts before granting external access.
- **No email delivery or MFA.** Providers need the registration URL and approved address from the admin. They sign in with a password and cannot request a reset by email.
- **Registration depends on the deployed webhook.** If Neon cannot reach the approval endpoint or the app cannot validate the request, registration stops.Test webhook changes on a hosted deployment.
- **Account creation and provider access can get out of sync.** If Neon creates the account but the profile transaction fails, the user cannot enter the workspace. The [recovery process](../05-open-questions.md#7-admin-and-provider-permissions) remains open.
