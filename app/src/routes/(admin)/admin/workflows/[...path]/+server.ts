import { dev } from "$app/env";
import { error, redirect } from "@sveltejs/kit";
import { hostedDashboards } from "../../../../../lib/server/admin-dashboards";
import type { RequestHandler } from "./$types";

// Keep the SDK's assets and data requests behind the same admin check as
// the page. Only local development serves the SDK UI from this process.
export const fallback: RequestHandler = async ({ request, locals }) => {
  if (!locals.user?.admin) error(403);
  if (!dev) redirect(303, hostedDashboards().workflows);

  // The SDK caches its handler and reads the same local runs as workflow web.
  const { createWorkflowWebHandler } = await import("@workflow/web/handler");
  const handle = await createWorkflowWebHandler({
    basename: "/admin/workflows",
  });
  const response = await handle(request);
  // The SDK serves CSS under its mount path but emits root-relative font
  // URLs. Resolve those assets beside the stylesheet, inside the admin route.
  if (
    response.ok &&
    response.headers.get("content-type")?.startsWith("text/css")
  ) {
    const css = (await response.text()).replaceAll("url(/assets/", "url(./");
    return new Response(css, { headers: { "content-type": "text/css" } });
  }
  return response;
};
