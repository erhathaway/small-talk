// Acknowledge a result only after its authorized destination has loaded.
import { error } from "@sveltejs/kit";
import { z } from "zod";
import { aiMarkSeen } from "../../../../../../../domain/ai-research";
import { database } from "../../../../../lib/server/database";
import type { RequestHandler } from "./$types";
export const POST: RequestHandler = async ({ locals, params }) => {
  if (!locals.user?.provider) error(403);
  if (!z.uuid().safeParse(params.jobId).success) error(404);
  await aiMarkSeen(database(), locals.user, params.jobId);
  return new Response(null, { status: 204 });
};
