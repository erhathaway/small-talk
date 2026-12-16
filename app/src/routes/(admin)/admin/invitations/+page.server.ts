import { listUsers } from "../../../../../../domain/users";
import { manageUser } from "./manage-user";
import { dev } from "$app/env";
import { APP_URL } from "$app/env/private";
import { error, fail } from "@sveltejs/kit";
import { z } from "zod";
import {
  approveProvider,
  accept,
  undoRejectedCreation,
} from "../../../../../../domain/onboarding";
import {
  createdIdentity,
  onboarding,
  verifiedGrant,
} from "../../../../../../types/auth";
import { database } from "../../../../lib/server/database";
import { authRequest } from "../../../../lib/server/session";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, url }) => {
  if (!locals.user?.admin) error(403);
  const configured = z.url({ protocol: /^https$/ }).safeParse(APP_URL);
  const origin = !dev && configured.success ? configured.data : url.origin;
  return {
    local: dev,
    registrationUrl: new URL("/register", origin).href,
    loginUrl: new URL("/login", origin).href,
    users: await listUsers(database(), locals.user),
  };
};

export const actions: Actions = {
  default: async (event) => {
    const actor = event.locals.user;
    // A seeded identity can preview Users but cannot provision accounts.
    if (!actor?.admin || event.locals.development) error(403);
    const data = Object.fromEntries(await event.request.formData());
    const db = database();
    if (data.mode === "confirm") {
      const grant = verifiedGrant.safeParse(data);
      if (
        !grant.success ||
        !(await accept(db, grant.data.email, grant.data.id, {
          method: "confirm",
          requestId: grant.data.requestId,
          actor,
          role: grant.data.role,
        }))
      )
        return fail(409, {
          message: "Check the registered identity and confirm ownership.",
        });
      return {
        message: "Provider access confirmed.",
        outcome: "confirmed" as const,
      };
    }
    if (data.mode !== "invite" && data.mode !== "create")
      return manageUser(event, data);
    const parsed = onboarding.safeParse(data);
    if (!parsed.success)
      return fail(400, {
        message:
          "Enter a valid email and permissions. Account passwords must be 8–128 characters.",
      });
    const input = parsed.data;
    const { email, role, mode } = input;
    const outcome = await approveProvider(
      db,
      actor,
      { email, role, mode },
      input.convert,
    );
    if (outcome === "registered")
      return fail(409, {
        message:
          "This address already has an account. Existing credentials were left unchanged.",
      });
    if (outcome === "pending")
      return fail(409, {
        message:
          "This address already has a pending invitation or setup request.",
        pending: email,
      });
    if (input.mode === "invite")
      return {
        outcome: "approved" as const,
        message: email + " is approved. Share the registration link directly.",
      };

    // The directory gets an ordinary user. Only the application can grant
    // access to Small Talk's admin tools. Never serialize the password or
    // forward the new user's cookies to the signed-in admin.
    const body = { email, name: email.split("@")[0], password: input.password };
    try {
      const response = await authRequest(event, "admin/create-user", body);
      if (!response.ok) {
        if (response.status >= 400 && response.status < 500)
          await undoRejectedCreation(db, actor, email, outcome);
        return fail(400, {
          message:
            response.status === 403 || response.status === 401
              ? "Check your admin session. Hosted creation requires Neon Auth admin access."
              : "The directory declined account creation. Check Users before retrying.",
        });
      }
      const result: unknown = await response.json();
      const identity = createdIdentity.parse(result).user;
      if (
        identity.email !== email ||
        !(await accept(db, email, identity.id, {
          method: "create",
          requestId: outcome.requestId,
          actor,
          role,
        }))
      )
        return fail(409, {
          message:
            "The identity exists but access could not be confirmed. Refresh Users and verify the account.",
        });
    } catch {
      // An interrupted request may already have created the login. Never
      // retry automatically or expose the authentication service's payload.
      return fail(502, {
        message:
          "Could not confirm account creation. Refresh Users to check the identity before retrying.",
      });
    }
    return {
      outcome: "created" as const,
      email,
      message: "Account created for " + email + ".",
    };
  },
};
