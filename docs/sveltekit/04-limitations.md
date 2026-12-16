# SvelteKit limitations

These limits apply to the [authentication design](03-authentication.md) for the internal showcase. See [MVP limitations](../03-limitations.md) for product scope and data handling.

## Local development

- **Local sessions are synthetic.** Seeded accounts exercise normal permission checks. Use a hosted environment to test registration, sign-in, sign-out and session expiry.
- **Each checkout has separate data.** Local approvals, edits and deletions stay in the checkout. Live extraction still calls AI Gateway and incurs charges.
- **The shortcut is local only.** It requires a loopback-only development server. Every deployment requires a real session for protected routes.

## Invitations and sign-in

- **Separate directory privileges.** Hosted directory changes require the operator to have Neon Auth admin access as well as Small Talk admin access. The initial hosted admin needs [bootstrap access](03-authentication.md#hosted-administrator-access).
- **An approved address is unverified.** Anyone who knows a pending address can register first. Require verified ownership for new and existing accounts before granting external access.
- **No email delivery or MFA.** Providers need the registration URL and approved address from the admin. They sign in with a password and cannot request a reset by email.
- **Hosted registration depends on signed webhooks.** If the approval endpoint is unreachable or signature verification fails, hosted registration stops.
- **Partial account setup.** If an identity exists without a profile, an admin must [verify the account](03-authentication.md#invitation-and-registration) before granting access. Admins know passwords they set directly.
