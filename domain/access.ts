import { eq, and, desc, sql, isNull } from "drizzle-orm";
import {
  administrators,
  providers,
  developmentIdentities,
  clients,
  providerInvitations,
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
  return db
    .select()
    .from(clients)
    .where(eq(clients.providerId, user.id))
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

export function listInvitations(db: Database, user: Identity) {
  if (!user.admin) throw new Error("Administrator required");
  return db
    .select({
      email: providerInvitations.email,
      acceptedAt: providerInvitations.acceptedAt,
    })
    .from(providerInvitations)
    .orderBy(desc(providerInvitations.invitedAt));
}

export async function invite(db: Database, user: Identity, email: string) {
  if (!user.admin) throw new Error("Administrator required");
  return db
    .insert(providerInvitations)
    .values({ email, invitedBy: user.id })
    .onConflictDoNothing()
    .returning({ email: providerInvitations.email });
}

export async function approved(db: Database, email: string) {
  const rows = await db
    .select({ email: providerInvitations.email })
    .from(providerInvitations)
    .where(
      and(
        eq(providerInvitations.email, email),
        isNull(providerInvitations.acceptedBy),
      ),
    );
  return rows.length === 1;
}

// Only a signed creation event can claim a pending invitation.
export async function accept(db: Database, email: string, id: string) {
  return db.transaction(async (tx) => {
    const [invitation] = await tx
      .select()
      .from(providerInvitations)
      .where(eq(providerInvitations.email, email))
      .for("update");
    if (!invitation || invitation.acceptedBy)
      return invitation?.acceptedBy === id;
    await tx.insert(providers).values({ id });
    await tx
      .update(providerInvitations)
      .set({ acceptedBy: id, acceptedAt: sql`now()` })
      .where(eq(providerInvitations.email, email));
    return true;
  });
}
