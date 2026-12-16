import { fail, redirect } from "@sveltejs/kit";
import { registration } from "../../../../../types/auth";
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
    const response = await authRequest(event, "sign-up/email", input.data);
    if (!response.ok)
      return fail(400, {
        message:
          "Registration failed. Check with your administrator that registration is open and your email is approved.",
      });
    redirect(303, "/");
  },
};
