/** Credential operations belong to Better Auth. Only the verified session
 * cookie crosses that boundary, and a directory error never echoes a secret. */
import { error, fail } from "@sveltejs/kit";
import { z } from "zod";
import {
  changeAccess,
  directoryTarget,
  recordDirectoryAction,
} from "../../../../../../domain/users";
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
  const target = await directoryTarget(
    db,
    actor,
    input.id,
    input.email,
    input.mode === "delete",
  );
  if (!target) return stale();
  let passwordSet = false;
  try {
    if (input.mode === "password") {
      const res = await authRequest(event, "admin/set-user-password", {
        userId: target.id,
        newPassword: input.password,
      });
      if (!res.ok || !changed.safeParse(await res.json()).success)
        return declined(res.status);
      passwordSet = true;
      await recordDirectoryAction(db, actor, target.id, "password");
    }
    // Replacing the password alone leaves existing sessions usable.
    const removing = input.mode === "delete";
    const res = await authRequest(
      event,
      removing ? "admin/remove-user" : "admin/revoke-user-sessions",
      { userId: target.id },
    );
    if (!res.ok || !changed.safeParse(await res.json()).success) {
      if (passwordSet) return partial();
      return declined(res.status);
    }
    if (removing && (await resolveUser(db, { id: target.id }))) return stale();
    await recordDirectoryAction(
      db,
      actor,
      target.id,
      removing ? "delete" : "sessions",
    );
  } catch {
    if (passwordSet) return partial();
    return fail(502, {
      message:
        "Could not confirm the directory change. Refresh Users before retrying.",
    });
  }
  if (input.mode === "delete") {
    await cleanup(target.uploads);
    return done("Account and provider data deleted.");
  }
  return done(
    passwordSet
      ? "Password updated and sessions revoked."
      : "Signed out on all devices.",
  );
}

function partial() {
  return fail(502, {
    message:
      "Password updated. Revoke sessions again to confirm all devices are signed out.",
  });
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
