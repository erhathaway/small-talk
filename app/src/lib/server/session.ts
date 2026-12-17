import { dev } from "$app/env";
import { NEON_AUTH_BASE_URL } from "$app/env/private";
import { error, type RequestEvent } from "@sveltejs/kit";
import { z } from "zod";
import { database } from "./database";
import { resolveUser } from "../../../../domain/access";

const token = /^(?:__Secure-)?[\w.-]+\.session_token=[\w.%=+/-]+$/;
const session = z.object({ user: z.object({ id: z.uuid() }) });
const cookieName = "small-talk.session";

export function authUrl() {
  if (!NEON_AUTH_BASE_URL) error(503, "Neon Auth is not configured.");
  return z
    .url({ protocol: /^https$/ })
    .parse(NEON_AUTH_BASE_URL)
    .replace(/\/$/, "");
}

// Forward only the authentication session cookie. Other app cookies stay on this origin.
export async function authRequest(
  { cookies, url, locals }: RequestEvent,
  path:
    | "sign-in/email"
    | "sign-up/email"
    | "admin/create-user"
    | "admin/remove-user"
    | "admin/set-user-password"
    | "admin/revoke-user-sessions"
    | "get-session"
    | "sign-out"
    | "delete-user"
    | "confirm-password",
  body?: object,
  creationRequestId?: string,
) {
  // Management deletion requires a password check. The resulting login
  // must not replace the browser session, even if it returns a different ID.
  const confirming = path === "confirm-password";
  const managing = path.startsWith("admin/");
  if (managing && (!locals.user?.admin || locals.development)) error(403);
  const saved = confirming ? undefined : cookies.get(cookieName);
  const endpoint = confirming ? "sign-in/email" : path;
  const base = dev ? url.origin + "/api/auth" : authUrl();
  const request = new Request(base + "/" + endpoint, {
    method: body ? "POST" : "GET",
    headers: {
      origin: url.origin,
      // Neon sends the caller's user agent back in the signed webhook.
      // Correlate this call with its reservation without forwarding browser headers.
      ...(path === "admin/create-user" && creationRequestId
        ? { "user-agent": "SmallTalk/" + creationRequestId }
        : {}),
      ...(body ? { "content-type": "application/json" } : {}),
      ...(saved && token.test(saved) ? { cookie: saved } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  const response = dev
    ? await (
        await import("./local-auth")
      )
        .localAuth(url.origin, managing ? locals.user?.id : undefined)
        .handler(request)
    : await fetch(request);
  // Provisioning must never adopt a session for the newly created user.
  if (confirming || managing) return response;
  // A wrong password does not invalidate an otherwise valid session.
  if (
    path === "sign-out" ||
    (path === "get-session" && response.status === 401)
  )
    cookies.delete(cookieName, { path: "/" });
  if (response.ok && path !== "sign-out") {
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(";")[0];
      if (token.test(pair))
        cookies.set(cookieName, pair, {
          path: "/",
          httpOnly: true,
          sameSite: "lax",
          secure: url.protocol === "https:",
        });
    }
  }
  return response;
}

export async function currentUser(event: RequestEvent) {
  if (!event.cookies.get(cookieName)) return null;
  const res = await authRequest(event, "get-session");
  if (res.status === 401) return null;
  if (!res.ok) error(503, "Could not verify the session.");
  const data = session.nullable().parse(await res.json());
  if (!data) {
    event.cookies.delete(cookieName, { path: "/" });
    return null;
  }
  return resolveUser(database(), { id: data.user.id });
}

export function signOutLocally(event: RequestEvent) {
  event.cookies.delete(cookieName, { path: "/" });
}
