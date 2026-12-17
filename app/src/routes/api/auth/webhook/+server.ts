import { z } from "zod";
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
  const agent = event.event_data.user_agent;
  const requestId = agent?.startsWith("SmallTalk/")
    ? z.uuid().safeParse(agent.slice("SmallTalk/".length)).data
    : undefined;
  if (event.event_type === "user.before_create")
    return json({
      allowed: await approved(database(), event.user.email, requestId),
    });
  // The admin action holds a lock on the reservation while calling Neon.
  // Let that action bind the returned ID. Trying to claim it here would
  // wait on the caller and could turn an untrusted header into a grant.
  if (requestId) return new Response(null, { status: 204 });
  if (!(await accept(database(), event.user.email, event.user.id)))
    error(403, "No matching invitation");
  return new Response(null, { status: 204 });
};
