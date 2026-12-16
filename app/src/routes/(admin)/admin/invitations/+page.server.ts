import { APP_URL } from "$app/env/private";
import { error, fail } from "@sveltejs/kit";
import { z } from "zod";
import { invite, listInvitations } from "../../../../../../domain/access";
import { email } from "../../../../../../types/auth";
import { database } from "../../../../lib/server/database";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, url }) => {
  if (!locals.user?.admin) error(403);
  const origin = z.url({ protocol: /^https$/ }).safeParse(APP_URL);
  // A local bypass would mask registration, so never share its origin.
  const registrationUrl = origin.success
    ? new URL("/register", origin.data).href
    : locals.development
      ? null
      : new URL("/register", url.origin).href;
  return {
    registrationUrl,
    invitations: await listInvitations(database(), locals.user),
  };
};

export const actions: Actions = {
  default: async ({ request, locals }) => {
    if (!locals.user?.admin) error(403);
    const input = email.safeParse((await request.formData()).get("email"));
    if (!input.success)
      return fail(400, { message: "Enter a valid provider email address." });
    const outcome = await invite(database(), locals.user, input.data);
    const messages = {
      approved: `${input.data} is approved. Share the registration link directly.`,
      pending: `${input.data} already has a pending invitation.`,
      registered: `${input.data} already has an account.`,
    };
    return { message: messages[outcome], outcome };
  },
};
