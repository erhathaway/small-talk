import { fail, redirect } from "@sveltejs/kit";
import { dev } from "$app/env";
import { database } from "../../../lib/server/database";
import { approved, accept } from "../../../../../domain/onboarding";
import {
  createdIdentity,
  registration,
  localSeedEmails,
} from "../../../../../types/auth";
import { authRequest } from "../../../lib/server/session";
import type { Actions } from "./$types";
export const actions: Actions = {
  default: async (event) => {
    const input = registration.safeParse(
      Object.fromEntries(await event.request.formData()),
    );
    if (!input.success)
      return fail(400, {
        message: "Enter a name, email and password of 8–128 characters.",
      });
    // Neon validates the signed webhook on hosted deployments. Local
    // Better Auth is reachable only through this action, so check here too.
    if (
      (dev && localSeedEmails.includes(input.data.email)) ||
      !(await approved(database(), input.data.email))
    )
      return fail(403, {
        message:
          "Ask an administrator to approve this email before registering.",
      });
    const response = await authRequest(event, "sign-up/email", input.data);
    if (!response.ok)
      return fail(400, {
        message:
          "Registration failed. Check with your administrator that registration is open and your email is approved.",
      });
    if (dev) {
      const account = createdIdentity.safeParse(await response.json());
      if (
        !account.success ||
        account.data.user.email !== input.data.email ||
        !(await accept(database(), input.data.email, account.data.user.id))
      )
        return fail(409, {
          message:
            "Registration needs administrator review. Contact your administrator.",
        });
    }
    redirect(303, "/");
  },
};
