import { APP_URL } from "$app/env/private";
import { z } from "zod";
import { fail, error } from "@sveltejs/kit";
import { invite, listInvitations } from "../../../../../../domain/access";
import { email } from "../../../../../../types/auth";
import { database } from "../../../../lib/server/database";
import type { Actions, PageServerLoad } from "./$types";
export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user?.admin) error(403);
  const origin = z.url({ protocol: /^https$/ }).safeParse(APP_URL);
  const registrationUrl = origin.success
    ? new URL("/register", origin.data).href
    : locals.development
      ? null
      : "/register";
  return {
    registrationUrl,
    invitations: await listInvitations(database(), locals.user),
  };
};
export const actions: Actions = {
  default: async ({ request, locals }) => {
    if (!locals.user?.admin) error(403);
    const input = email.safeParse((await request.formData()).get("email"));
    if (!input.success) return fail(400, { message: "Enter a valid email." });
    const rows = await invite(database(), locals.user, input.data);
    return {
      message: rows.length
        ? "Email approved. No email was sent."
        : "This address is already listed.",
    };
  },
};
