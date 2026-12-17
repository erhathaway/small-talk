# SvelteKit limitations

These limits apply to the [authentication design](03-authentication.md) for the internal showcase. See [MVP limitations](../03-limitations.md) for product scope and data handling.

## Local development

- **The default shortcut skips authentication.** Set `DEV_AUTH_BYPASS=false` and restart Vite to test [local Better Auth sessions](03-authentication.md#local-development). Hosted Neon Auth callbacks and management API calls still require a hosted environment.
- **Each checkout has separate data.** Local approvals, edits and deletions stay in the checkout. Live extraction still calls AI Gateway and incurs charges.
- **The shortcut is local only.** It requires a loopback-only development server. Every deployment requires a real session for protected routes.

## Invitations and sign-in

- **Separate directory privileges.** Hosted directory changes require the operator to have Neon Auth admin access as well as Small Talk admin access. The initial hosted admin needs [bootstrap access](03-authentication.md#hosted-administrator-access).
- **An approved address is unverified.** Anyone who knows a pending address can register first. Require verified ownership for new and existing accounts before granting external access.
- **No email delivery or MFA.** Providers need the registration URL and approved address from the admin. They sign in with a password and cannot request a reset by email.
- **Hosted registration depends on signed webhooks.** If the approval endpoint is unreachable or signature verification fails, hosted registration stops.
- **Partial account setup.** If an identity exists without a profile, an admin must [verify the account](03-authentication.md#invitation-and-registration) before granting access. Admins know passwords they set directly.

## Account management

- **A replacement invitation can be claimed by an earlier signup.** Ordinary registration matches the invitation by email. If an admin revokes and reissues it between approval and login creation, the original signup can consume the new invitation. Admin access still requires separate confirmation.
- **An email change can block admin approval.** If a registered provider changes their directory email before confirmation, Users displays the new address. Confirmation requires the address to match both the original invitation and the directory. Neither address satisfies both checks.
- **Concurrent account creation can time out.** Four direct creations on one server instance can occupy all four database connections while waiting for Neon. If the blocking webhooks reach that instance, they also need a connection. The directory calls can time out after eight seconds. Refresh Users and [check for a login](03-authentication.md#troubleshooting-direct-creation) before retrying.
- **Direct creation markers have no independent expiry.** After an interrupted request, the request UUID and matching email can still authorize directory creation while the reservation remains pending. The marker alone grants neither a provider profile nor admin permissions.

## Database test isolation

**Use only a disposable local database for the [report integration test](06-provider-reports.md#database-checks).** Migration `0009_auth_deletion_triggers.sql` targets seven functions in `public` by name. On an empty database the test fails because `public.audit_access()` is missing. On a migrated database it can pass while changing those functions’ privileges, execution context and search path. Dropping the temporary test schema leaves those changes in place.

## Authentication test coverage

The tests check webhook signatures and reservation matching separately. They do not exercise the full signed `user.before_create` and `user.created` sequence through the route. Database tests verify the deletion restriction, but neither server action has a test proving that it rejects a protected deletion before contacting Auth.
