import type { Handle } from "@sveltejs/kit/hooks";
import { dev } from "$app/env";
import { DEV_AUTH_BYPASS, DEV_AUTH_ROLE, VERCEL } from "$app/env/private";
import { error, redirect } from "@sveltejs/kit";
import { developmentAccount } from "../../types/auth";
import { resolveUser } from "../../domain/access";
import { database } from "./lib/server/database";
import { currentUser } from "./lib/server/session";
import { allowDevelopment } from "./lib/server/development";

export const handle: Handle = async ({ event, resolve }) => {
  const route = event.route.id;
  if (!route || route === "/api/auth/webhook") return resolve(event);
  // Both local modes have publicly documented demo credentials.
  if (
    dev &&
    !allowDevelopment(VERCEL, event.getClientAddress(), event.url.hostname)
  )
    error(403, "Local development requires a loopback connection.");
  const local = dev && DEV_AUTH_BYPASS === "true";
  event.locals.development = local;
  // A local identity would mask the result of a real registration or sign-in.
  if (local && route.startsWith("/(auth)/")) redirect(303, "/");
  if (local) {
    const role = developmentAccount.safeParse(DEV_AUTH_ROLE);
    if (!role.success) error(503, "Select a development account.");
    const user = await resolveUser(database(), { role: role.data });
    // A provider-only preview must never silently inherit admin tools.
    if (!user?.provider || user.admin !== (role.data === "admin"))
      error(503, "Development account unavailable.");
    event.locals.user = user;
  } else event.locals.user = await currentUser(event);
  const user = event.locals.user;
  if (route.startsWith("/(admin)/") || route.startsWith("/(provider)/")) {
    if (!user) redirect(303, "/login");
    if (route.startsWith("/(admin)/") ? !user.admin : !user.provider)
      error(403, "Access denied.");
  }
  const response = await resolve(event);
  response.headers.set("cache-control", "private, no-store");
  return response;
};
