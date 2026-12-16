import { error } from "@sveltejs/kit";
import { z } from "zod";
import { getClient } from "../../../../../../../domain/access";
import { demoClientId } from "../../../../../../../types/auth";
import { database } from "../../../../../lib/server/database";
import type { PageServerLoad } from "./$types";
export const load: PageServerLoad = async ({ locals, params }) => {
  if (!locals.user?.provider) error(403);
  if (!z.uuid().safeParse(params.clientId).success) error(404);
  const client = await getClient(database(), locals.user, params.clientId);
  if (!client) error(404);
  return {
    name: client.displayName ?? "Unnamed client",
    sample: client.id === demoClientId,
  };
};
