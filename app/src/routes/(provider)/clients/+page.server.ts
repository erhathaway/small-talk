/** A client is a profile belonging to the current provider. Creating it
 * never creates a login. Return only the names and IDs needed for the list. */
import { saveClient } from "../../../../../domain/clients";
import { clientProfile } from "../../../../../types/client";
import { demoClientId } from "../../../../../types/auth";
import { error, redirect, fail } from "@sveltejs/kit";
import { listClients } from "../../../../../domain/access";
import { database } from "../../../lib/server/database";
import type { Actions, PageServerLoad } from "./$types";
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

export const actions: Actions = {
  create: async ({ locals, request }) => {
    if (!locals.user?.provider) error(403);
    const input = clientProfile.safeParse({
      displayName: (await request.formData()).get("name"),
      context: {},
    });
    if (!input.success)
      return fail(400, { message: "Use up to 120 characters for the name." });
    const row = await saveClient(database(), locals.user, input.data);
    if (!row) error(403);
    redirect(303, "/clients/" + row.id + "/reports");
  },
};
