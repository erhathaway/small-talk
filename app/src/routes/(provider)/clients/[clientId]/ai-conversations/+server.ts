// Create and list threads only within the selected client.
import { json, error } from "@sveltejs/kit";
import { aiScope } from "../../../../../lib/server/ai-chat";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) =>
  json(await (await aiScope(event)).list());
export const POST: RequestHandler = async (event) => {
  const thread = await (await aiScope(event)).create();
  if (!thread) error(404);
  return json(thread, { status: 201 });
};
