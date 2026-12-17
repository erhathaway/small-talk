/** Credential operations belong to Better Auth. Only the verified session
 * cookie crosses that boundary, and a directory error never echoes a secret. */
import { error, fail } from "@sveltejs/kit";
import { z } from "zod";
import {
  changeAccess,
  deletionProtected,
  withDirectoryAdmin,
  recordDirectoryAction,
} from "../../../../../../domain/users";
import {
  directoryRejected,
  finishDirectoryChange,
} from "./finish-directory-change";
import { resolveUser } from "../../../../../../domain/access";
import { userAction } from "../../../../../../types/auth";
import { database } from "../../../../lib/server/database";
import { authRequest } from "../../../../lib/server/session";
import { cleanup } from "../../../../lib/server/provider-reports";
import type { RequestEvent } from "./$types";

const changed = z.union([
  z.object({ success: z.literal(true) }),
  z.object({ status: z.literal(true) }),
]);

export async function manageUser(
  event: RequestEvent,
  fields: Record<string, FormDataEntryValue>,
) {
  const actor = event.locals.user;
  if (!actor?.admin || event.locals.development) error(403);
  const parsed = userAction.safeParse(fields);
  if (!parsed.success)
    return fail(400, {
      message: "Check the confirmation and account details.",
    });
  const input = parsed.data;
  const db = database();
  const stale = () =>
    fail(409, {
      message:
        "The account or request has changed. Refresh Users and try again.",
    });
  const done = (message: string) => ({ outcome: "managed" as const, message });
  if (
    input.mode === "promote" ||
    input.mode === "demote" ||
    input.mode === "revoke"
  ) {
    if (!(await changeAccess(db, actor, input))) return stale();
    return done(
      input.mode === "revoke" ? "Invitation revoked." : "Permissions updated.",
    );
  }
  const userId = input.id;
  const removing = input.mode === "delete";
  if (removing && (await deletionProtected(db, userId)))
    return fail(403, { message: "This account is protected from deletion." });
  let password: "password" | "password_unconfirmed" | undefined;
  let dispatched = false;
  let sessionsRevoked = false;
  let denial: number | undefined;
  try {
    const authorized = await withDirectoryAdmin(
      db,
      actor,
      { id: userId, email: input.email, removing },
      async () => {
        if (input.mode === "password") {
          // A timeout can arrive after Auth commits. Try to close old sessions
          // even when the password response was lost, without replaying the reset.
          const response = await authRequest(event, "admin/set-user-password", {
            userId,
            newPassword: input.password,
          }).catch(() => null);
          if (response && directoryRejected(response.status)) {
            denial = response.status;
            return true;
          }
          password = (await acknowledged(response))
            ? "password"
            : "password_unconfirmed";
        }
        dispatched = true;
        const response = await authRequest(
          event,
          removing ? "admin/remove-user" : "admin/revoke-user-sessions",
          { userId },
        );
        if (directoryRejected(response.status)) denial = response.status;
        if (!removing) sessionsRevoked = await acknowledged(response);
        return true;
      },
    );
    if (!authorized && removing)
      return fail(409, {
        message:
          "Another removal is in progress or access changed. Refresh Users before retrying.",
      });
    if (!authorized) return stale();
  } catch {
    // An interrupted call may already have removed the account. Fall
    // through to the same directory check as a successful response.
    if (!dispatched)
      return fail(502, {
        message: "Could not start the directory operation. Refresh Users.",
      });
  }
  if (!dispatched) return declined(denial ?? 502);

  const result = await finishDirectoryChange(
    {
      password,
      sessionsRevoked,
      sessionsDeclined: denial !== undefined,
      removing,
    },
    async () => !!(await resolveUser(db, { id: userId })),
    (operation) => recordDirectoryAction(db, actor, userId, operation),
    () => cleanup({ providerId: userId }),
  );
  const auditWarning = result.audited
    ? ""
    : " Audit logging failed. Check the account history.";
  if (result.deletion === "unknown")
    return fail(502, {
      message:
        "Could not verify account deletion. Refresh Users before retrying." +
        (result.cleanupFailed
          ? " Private file cleanup also needs verification."
          : "") +
        auditWarning,
    });
  // A confirmed deletion must refresh the directory even if storage is
  // offline. Leaving the destructive form open would invite a second delete.
  if (result.cleanupFailed)
    return {
      outcome: "warning" as const,
      message:
        "Account deleted. Private file cleanup is still pending." +
        auditWarning,
    };
  if (result.deletion === "present")
    return denial
      ? declined(denial)
      : fail(502, {
          message:
            "The account is still present. Refresh Users before retrying deletion.",
        });
  if (password === "password_unconfirmed")
    return fail(502, {
      message:
        (sessionsRevoked
          ? "Password change unconfirmed. Existing sessions were revoked."
          : "Password change unconfirmed. Revoke sessions and check the account.") +
        auditWarning,
    });
  if (!removing && !sessionsRevoked)
    return password
      ? {
          outcome: "warning" as const,
          message:
            "Password updated. Revoke sessions again to confirm all devices are signed out." +
            auditWarning,
        }
      : denial
        ? declined(denial)
        : fail(502, {
            message:
              "Could not confirm sign-out. Retry Revoke sessions to sign out all devices." +
              auditWarning,
          });
  const message = removing
    ? "Account and provider data deleted."
    : password
      ? "Password updated and sessions revoked."
      : "Signed out on all devices.";
  return result.audited
    ? done(message)
    : { outcome: "warning" as const, message: message + auditWarning };
}

async function acknowledged(response: Response | null) {
  if (!response?.ok) return false;
  return changed.safeParse(await response.json().catch(() => null)).success;
}

function declined(status: number) {
  return status === 401 || status === 403
    ? fail(403, {
        message:
          "Check your admin session and directory permissions. Hosted accounts require Neon Auth admin access.",
      })
    : fail(502, {
        message:
          "The directory declined the change. Refresh Users and check the account.",
      });
}
