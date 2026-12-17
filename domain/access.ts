// Resolve the signed-in identity and restrict client reads to its provider.
import { eq, and, sql } from "drizzle-orm";
import {
  administrators,
  aiConversations,
  labDocuments,
  labExtractions,
  providers,
  developmentIdentities,
  clients,
  userInNeonAuth,
} from "../generated/schema";
import type { Database } from "../db/connection";
import { identity, type DevelopmentRole, type Identity } from "../types/auth";

export async function resolveUser(
  db: Database,
  source: { id: string } | { role: DevelopmentRole },
) {
  const [row] = await db
    .select({
      id: userInNeonAuth.id,
      provider: sql<boolean>`${providers.id} is not null`,
      admin: sql<boolean>`${administrators.id} is not null`,
    })
    .from(userInNeonAuth)
    .leftJoin(providers, eq(providers.id, userInNeonAuth.id))
    .leftJoin(administrators, eq(administrators.id, userInNeonAuth.id))
    .leftJoin(
      developmentIdentities,
      eq(developmentIdentities.userId, userInNeonAuth.id),
    )
    .where(
      "role" in source
        ? eq(developmentIdentities.role, source.role)
        : eq(userInNeonAuth.id, source.id),
    );
  return row ? identity.parse(row) : null;
}

export function listClients(db: Database, user: Identity) {
  if (!user.provider) throw new Error("Provider required");
  // Count threads separately so each extraction doesn't repeat every chat.
  // Only completed versions have a result. Identical uploads share a hash.
  return db
    .select({
      id: clients.id,
      displayName: clients.displayName,
      chatCount: db.$count(
        aiConversations,
        and(
          eq(aiConversations.providerId, user.id),
          eq(aiConversations.clientId, clients.id),
        ),
      ),
      pdfCount: sql<number>`count(distinct ${labDocuments.sha256})
        filter (where ${labExtractions.result} is not null)`.mapWith(Number),
    })
    .from(clients)
    .leftJoin(labDocuments, eq(labDocuments.clientId, clients.id))
    .leftJoin(labExtractions, eq(labExtractions.documentId, labDocuments.id))
    .where(eq(clients.providerId, user.id))
    .groupBy(clients.id)
    .orderBy(clients.displayName);
}

export async function getClient(db: Database, user: Identity, id: string) {
  if (!user.provider) return;
  const [client] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.id, id), eq(clients.providerId, user.id)));
  return client;
}

// Use the signed-in provider's directory address for password confirmation.
// Neither the address nor the identity to delete comes from the form.
// A copied Neon branch can contain the same UUID. Verify the actual
// connection before using a management key to delete that UUID remotely.
export async function providerEmail(
  db: Database,
  user: Identity,
  project: string,
  branch: string,
) {
  if (!user.provider) return;
  const [row] = await db
    .select({ email: userInNeonAuth.email })
    .from(userInNeonAuth)
    .innerJoin(providers, eq(providers.id, userInNeonAuth.id))
    .where(
      and(
        eq(providers.id, user.id),
        sql`current_setting('neon.project_id', true) = ${project}`,
        sql`current_setting('neon.branch_id', true) = ${branch}`,
      ),
    );
  return row?.email;
}
