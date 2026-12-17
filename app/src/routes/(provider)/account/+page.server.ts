import { deletionProtected, lastAdmin } from "../../../../../domain/users";
/** Delete the authenticated identity through managed Auth. The resulting
 * database cascade is authoritative, including for dual-role accounts. */
import { dev } from "$app/env";
import { error, fail, redirect } from "@sveltejs/kit";
import { z } from "zod";
import { authRequest, signOutLocally } from "../../../lib/server/session";
import { database } from "../../../lib/server/database";
import { cleanup } from "../../../lib/server/provider-reports";
import { providerEmail, resolveUser } from "../../../../../domain/access";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user?.provider) error(403);
  return {
    deletionProtected: await deletionProtected(database(), locals.user.id),
  };
};

export const actions: Actions = {
  default: async (event) => {
    const { NEON_BRANCH_ID, NEON_PROJECT_ID, NEON_AUTH_DELETE_KEY } =
      process.env;
    const user = event.locals.user;
    if (!user?.provider || event.locals.development) error(403);
    if (await deletionProtected(database(), user.id))
      return fail(403, { message: "This account is protected from deletion." });
    const parsed = z
      .object({
        password: z.string().min(1).max(128),
        confirm: z.literal("DELETE"),
      })
      .safeParse(Object.fromEntries(await event.request.formData()));
    if (!parsed.success)
      return fail(400, { message: "Enter your password and type DELETE." });
    if (user.admin && (await lastAdmin(database(), user.id)))
      return fail(409, {
        message:
          "Make another provider an administrator before deleting your account.",
      });
    const { password } = parsed.data;
    if (!dev && NEON_AUTH_DELETE_KEY) {
      // Branches without self-service deletion use Neon's management API.
      // Verify the password against the same identity before using this
      // server credential. Never fall back to it on a rejected password.
      const segment = z.string().regex(/^[a-z0-9-]+$/);
      const project = segment.parse(NEON_PROJECT_ID);
      const branch = segment.parse(NEON_BRANCH_ID);
      const email = await providerEmail(database(), user, project, branch);
      if (!email) error(403);
      const verified = await authRequest(event, "confirm-password", {
        email,
        password,
      });
      if (!verified.ok)
        return fail(400, { message: "Password confirmation failed." });
      const identity = z
        .object({ user: z.object({ id: z.uuid() }) })
        .safeParse(await verified.json());
      if (!identity.success || identity.data.user.id !== user.id) error(403);
      const response = await fetch(
        "https://console.neon.tech/api/v2/projects/" +
          project +
          "/branches/" +
          branch +
          "/auth/users/" +
          user.id,
        {
          method: "DELETE",
          headers: { authorization: "Bearer " + NEON_AUTH_DELETE_KEY },
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        },
      );
      if (!response.ok)
        return fail(502, {
          message: "Neon Auth could not delete this account.",
        });
    } else {
      const response = await authRequest(event, "delete-user", { password });
      if (!response.ok)
        return fail(400, {
          message:
            "Account deletion failed. Check your password and whether account deletion is enabled.",
        });
    }
    // Some Auth configurations send a confirmation email. A successful
    // response alone doesn't mean the identity has already been removed.
    if (await resolveUser(database(), { id: user.id }))
      return fail(409, {
        message:
          "Your account still exists. Check for a confirmation email before retrying.",
      });
    signOutLocally(event);
    await cleanup({ providerId: user.id });
    redirect(303, "/");
  },
};
