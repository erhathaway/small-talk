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

// Forward only the managed session cookie. Other app cookies stay on this origin.
export async function authRequest(
  { cookies, url }: RequestEvent,
  path:
    | "sign-in/email"
    | "sign-up/email"
    | "get-session"
    | "sign-out"
    | "delete-user"
    | "confirm-password",
  body?: object,
) {
  // Management deletion requires a password check. The resulting login
  // must not replace the browser session, even if it returns a different ID.
  const confirming = path === "confirm-password";
  const saved = confirming ? undefined : cookies.get(cookieName);
  const endpoint = confirming ? "sign-in/email" : path;
  const response = await fetch(authUrl() + "/" + endpoint, {
    method: body ? "POST" : "GET",
    headers: {
      origin: url.origin,
      ...(body ? { "content-type": "application/json" } : {}),
      ...(saved && token.test(saved) ? { cookie: saved } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (confirming) return response;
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
