/** Every write uses the provider from the verified session. A client UUID
 * from a form or URL never establishes ownership by itself. */
import { and, eq } from "drizzle-orm";
import type { Database } from "../db/connection";
import { clients, labDocuments } from "../generated/schema";
import type { Identity } from "../types/auth";
import { clientProfile, type ClientProfile } from "../types/client";

export async function saveClient(
  db: Database,
  user: Identity,
  input: ClientProfile,
  id?: string,
) {
  if (!user.provider) return;
  const { displayName, context } = clientProfile.parse(input);
  const values = { displayName: displayName || null, context };
  const [row] = id
    ? await db
        .update(clients)
        .set(values)
        .where(and(eq(clients.providerId, user.id), eq(clients.id, id)))
        .returning({ id: clients.id })
    : await db
        .insert(clients)
        .values({ ...values, providerId: user.id })
        .returning({ id: clients.id });
  return row;
}

// Take a list of affected uploads before a cascade removes the rows.
// The cleanup queue remains authoritative, including concurrent uploads.
export async function ownedUploads(
  db: Database,
  user: Identity,
  clientId?: string,
) {
  if (!user.provider) throw new Error("Provider required");
  return db
    .select({ id: labDocuments.id, storage: labDocuments.storage })
    .from(labDocuments)
    .where(
      and(
        eq(labDocuments.uploadedBy, user.id),
        clientId ? eq(labDocuments.clientId, clientId) : undefined,
      ),
    );
}

export async function deleteClient(db: Database, user: Identity, id: string) {
  if (!user.provider) return;
  // Cascades remove the reports and their histories in the same transaction.
  // The database also queues each private folder before losing its ID.
  const [removed] = await db
    .delete(clients)
    .where(and(eq(clients.providerId, user.id), eq(clients.id, id)))
    .returning({ id: clients.id });
  return removed;
}
