/** The directory supplies login identities. Small Talk supplies permissions.
 * A pending invitation has no login yet, and a seed needs no invitation. */
import { alias } from "drizzle-orm/pg-core";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import {
  administrators,
  providers,
  providerInvitations as invites,
  userInNeonAuth as users,
  accessAudit,
  labDocuments,
} from "../generated/schema";
import type { Database } from "../db/connection";
import type { Identity, UserAction } from "../types/auth";

export async function listUsers(db: Pick<Database, "select">, actor: Identity) {
  if (!actor.admin) throw new Error("Administrator required");
  // Before registration only the email is known. Once accepted, the ID
  // remains authoritative even if the account changes its email.
  const candidate = alias(users, "candidate");
  return db
    .select({
      email: sql<string>`coalesce(${users.email}, ${invites.email})`,
      date: sql<string>`coalesce(${invites.invitedAt}, ${users.createdAt})`,
      requestId: invites.requestId,
      requestedAdmin: sql<boolean>`coalesce(${invites.requestedAdmin} and ${invites.grantConsumedAt} is null, false)`,
      createdByAdmin: invites.createdByAdmin,
      admin: sql<boolean>`${administrators.id} is not null`,
      registered: sql<boolean>`${providers.id} is not null`,
      directoryId: users.id,
      self: sql<boolean>`coalesce(${users.id} = ${actor.id},false)`,
    })
    .from(invites)
    .leftJoin(
      candidate,
      and(isNull(invites.acceptedBy), eq(candidate.email, invites.email)),
    )
    .fullJoin(
      users,
      eq(users.id, sql`coalesce(${invites.acceptedBy},${candidate.id})`),
    )
    .leftJoin(providers, eq(providers.id, users.id))
    .leftJoin(administrators, eq(administrators.id, users.id))
    .orderBy(
      desc(sql`coalesce(${invites.invitedAt}, ${users.createdAt})`),
      users.email,
    );
}

// Set the actor only for this transaction. A pooled connection must never
// attach the previous administrator's ID to another user's audit history.
export async function identifyAdmin(
  tx: Pick<Database, "execute" | "select">,
  actor: Identity,
) {
  if (!actor.admin) throw new Error("Administrator required");
  const [active] = await tx
    .select({ id: administrators.id })
    .from(administrators)
    .where(eq(administrators.id, actor.id))
    .for("key share");
  if (!active) throw new Error("Administrator required");
  await tx.execute(
    sql`select set_config('small_talk.actor', ${actor.id}, true)`,
  );
}

export async function changeAccess(
  db: Pick<Database, "transaction">,
  actor: Identity,
  input: UserAction,
) {
  return db.transaction(async (tx) => {
    await identifyAdmin(tx, actor);
    if (input.mode === "revoke") {
      const [removed] = await tx
        .delete(invites)
        .where(
          and(
            eq(invites.email, input.email),
            eq(invites.requestId, input.requestId),
            isNull(invites.acceptedBy),
            sql`not exists (select 1 from ${users} where ${users.email} = ${input.email})`,
          ),
        )
        .returning();
      if (!removed) return false;
      // Deleting the invitation erases its email history. Retain only the
      // request ID and the operator who cancelled it.
      await tx.insert(accessAudit).values({
        ownerId: actor.id,
        operation: "invitation.revoked",
        record: { requestId: input.requestId },
      });
      return true;
    }
    if (input.mode !== "promote" && input.mode !== "demote") return false;
    if (actor.id === input.id) return false;
    const [target] = await tx
      .select({ id: providers.id })
      .from(providers)
      .innerJoin(users, eq(users.id, providers.id))
      .where(and(eq(users.id, input.id), eq(users.email, input.email)))
      .for("update");
    if (!target) return false;
    if (input.mode === "promote") {
      // Pending admin invitations require the ownership confirmation flow.
      const [pending] = await tx
        .select()
        .from(invites)
        .where(
          and(
            eq(invites.acceptedBy, input.id),
            eq(invites.requestedAdmin, true),
            isNull(invites.grantConsumedAt),
          ),
        );
      if (pending) return false;
      return !!(
        await tx
          .insert(administrators)
          .values(target)
          .onConflictDoNothing()
          .returning()
      ).length;
    }
    return !!(
      await tx
        .delete(administrators)
        .where(eq(administrators.id, input.id))
        .returning()
    ).length;
  });
}

export async function lastAdmin(db: Pick<Database, "select">, id: string) {
  const rows = await db
    .select({ id: administrators.id })
    .from(administrators)
    .limit(2);
  return rows.length === 1 && rows[0].id === id;
}

// Before a directory call, match the ID and address the admin actually saw.
// The browser never supplies a storage key, password hash or session token.
export async function directoryTarget(
  db: Pick<Database, "select">,
  actor: Identity,
  id: string,
  email: string,
  removing: boolean,
) {
  if (!actor.admin || actor.id === id) return;
  const [target] = await db
    .select({ id: users.id })
    .from(users)
    .innerJoin(providers, eq(providers.id, users.id))
    .where(and(eq(users.id, id), eq(users.email, email)));
  if (!target) return;
  return {
    id,
    uploads: removing
      ? await db
          .select({ id: labDocuments.id, storage: labDocuments.storage })
          .from(labDocuments)
          .where(eq(labDocuments.uploadedBy, id))
      : [],
  };
}

// Auth operates on a separate connection. Its successful actions have no
// application row update for our triggers to observe. Store IDs only.
export async function recordDirectoryAction(
  db: Pick<Database, "insert">,
  actor: Identity,
  id: string,
  operation: "password" | "sessions" | "delete",
) {
  if (!actor.admin || actor.id === id)
    throw new Error("Administrator required");
  await db.insert(accessAudit).values({
    ownerId: actor.id,
    operation: "directory." + operation,
    record: { id },
  });
}
