import { resolve } from "node:path";
import { dev } from "$app/env";
import { hostedDashboards } from "../lib/server/admin-dashboards";
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ locals }) => {
  const admin = locals.user?.admin;
  // Never send a configured database URL to the browser. Only a loopback
  // development admin can see this checkout's password-free socket URL.
  // Import only in dev so the Vercel file tracer never follows .postgres.
  const local =
    dev && locals.development && admin
      ? await import("../../../db/local")
      : null;
  return {
    signedIn: !!locals.user,
    development: locals.development,
    admin,
    provider: locals.user?.provider,
    dashboards: admin && !dev ? hostedDashboards() : null,
    localResources: local
      ? {
          storage: [{ label: "Outputs folder", value: resolve("outputs") }],
          database: [
            {
              label: "PostgreSQL data folder",
              value: resolve(local.directory, "data"),
            },
            { label: "Connection URL", value: local.localUrl },
          ],
        }
      : null,
  };
};
