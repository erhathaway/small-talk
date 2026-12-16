import { redirect } from "@sveltejs/kit";
import { authRequest, signOutLocally } from "../../lib/server/session";
import type { RequestHandler } from "./$types";
export const POST: RequestHandler = async (event) => {
  try {
    if (event.locals.user && !event.locals.development)
      await authRequest(event, "sign-out", {});
  } finally {
    signOutLocally(event);
  }
  redirect(303, "/login");
};
