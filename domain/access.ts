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
      invitedAt: providerInvitations.invitedAt,
      acceptedAt: providerInvitations.acceptedAt,
    })
    .from(providerInvitations)
    .orderBy(desc(providerInvitations.invitedAt));
}

export async function invite(db: Database, user: Identity, email: string) {
  if (!user.admin) throw new Error("Administrator required");
  // Existing accounts never trigger the creation webhook a second time.
  const [account] = await db
    .select({ id: userInNeonAuth.id })
    .from(userInNeonAuth)
    .where(eq(userInNeonAuth.email, email))
    .limit(1);
  if (account) return "registered";

  const rows = await db
    .insert(providerInvitations)
    .values({ email, invitedBy: user.id })
    .onConflictDoNothing()
    .returning({ email: providerInvitations.email });
  return rows.length ? "approved" : "pending";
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
