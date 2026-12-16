import { fail, redirect } from "@sveltejs/kit";
import { credentials } from "../../../../../types/auth";
import { authRequest } from "../../../lib/server/session";
import type { Actions } from "./$types";

export const actions: Actions = {
  default: async (event) => {
    const input = credentials.safeParse(
      Object.fromEntries(await event.request.formData()),
    );
    if (!input.success)
      return fail(400, { message: "Enter your email and password." });
    const response = await authRequest(event, "sign-in/email", input.data);
    if (!response.ok)
      return fail(400, {
        message: "Sign-in failed. Check your email and password.",
      });
    redirect(303, "/");
  },
};
