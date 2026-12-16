// Imported only by the development server. Use SvelteKit form actions as the
// public interface so the same invitation and role checks run in both modes.
// There is no public catch-all Better Auth route or separate auth listener.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { betterAuth } from "better-auth";
import { admin } from "better-auth/plugins";
import { Pool } from "pg";
import { directory } from "../../../../db/local";

const pool = new Pool({
  host: directory,
  port: 5432,
  user: "small_talk",
  database: "small_talk",
  // Deleting an identity also runs the application audit triggers in public.
  // The embedded handler can outlive its request signal. Bound waits on
  // unrelated row locks inside the eight-second directory request budget.
  options: "-c search_path=neon_auth,public -c lock_timeout=4s",
  ssl: false,
  max: 4,
});
const secret = readFileSync(join(directory, "auth-secret"), "utf8").trim();

function createAuth(origin: string, operator?: string) {
  return betterAuth({
    baseURL: origin,
    secret,
    database: pool,
    emailAndPassword: { enabled: true },
    user: { deleteUser: { enabled: true } },
    advanced: { database: { generateId: "uuid" } },
    plugins: [admin({ adminUserIds: operator ? [operator] : [] })],
    telemetry: { enabled: false },
  });
}

// localhost and 127.0.0.1 are separate origins for cookies and CSRF checks.
const instances = new Map<string, ReturnType<typeof createAuth>>();
export function localAuth(origin: string, operator?: string) {
  // A local admin request must still carry that person's session cookie.
  // Never cache this permission beyond the current request.
  if (operator) return createAuth(origin, operator);
  let auth = instances.get(origin);
  if (!auth) {
    auth = createAuth(origin);
    instances.set(origin, auth);
  }
  return auth;
}
