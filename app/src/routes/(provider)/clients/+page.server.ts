import { demoClientId } from "../../../../../types/auth";
import { error } from "@sveltejs/kit";
import { listClients } from "../../../../../domain/access";
import { database } from "../../../lib/server/database";
import type { PageServerLoad } from "./$types";
export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user?.provider) error(403);
  const clients = await listClients(database(), locals.user);
  return {
    clients: clients.map(({ id, displayName }) => ({
      id,
      name: displayName?.trim() || "Unnamed client",
      sample: id === demoClientId,
    })),
  };
};
