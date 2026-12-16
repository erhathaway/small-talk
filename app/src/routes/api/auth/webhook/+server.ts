import { dev } from "$app/env";
import { json, error } from "@sveltejs/kit";
import { authUrl } from "../../../../lib/server/session";
import { verifyWebhook } from "../../../../lib/server/webhook";
import { database } from "../../../../lib/server/database";
import { accept, approved } from "../../../../../../domain/onboarding";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request }) => {
  if (dev) error(404);
  const event = await verifyWebhook(request, authUrl());
  if (!event) error(401, "Invalid signature");
  if (event.event_type === "user.before_create")
    return json({ allowed: await approved(database(), event.user.email) });
  if (!(await accept(database(), event.user.email, event.user.id)))
    error(403, "No matching invitation");
  return new Response(null, { status: 204 });
};
