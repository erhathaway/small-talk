import { identifyAdmin } from "./users";
/**
 * Small Talk owns access to the workspace. Better Auth owns passwords.
 * An approval can be claimed exactly once by the matching directory ID.
 */
import { and, eq, isNull, sql } from "drizzle-orm";
import {
  administrators,
  providers,
  providerInvitations as invites,
  userInNeonAuth as users,
} from "../generated/schema";
import type { Identity, Onboarding } from "../types/auth";
import type { Database } from "../db/connection";

// Reserve the address before contacting Auth. A failed direct creation
// cannot accidentally leave the address open for public registration.
export async function approveProvider(
  db: Pick<Database, "transaction">,
  actor: Identity,
  input: Pick<Onboarding, "email" | "role" | "mode">,
  convert?: string,
) {
  if (!actor.admin) throw new Error("Administrator required");
  const { email, role, mode } = input;
  const values = {
    invitedBy: actor.id,
    requestedAdmin: role === "admin",
    createdByAdmin: mode === "create",
  };
  return db.transaction(async (tx) => {
    await identifyAdmin(tx, actor);
    const [existing] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email));
    if (existing) return "registered" as const;
    const [newRow] = await tx
      .insert(invites)
      .values({ email, ...values })
      .onConflictDoNothing()
      .returning();
    if (newRow) return { requestId: newRow.requestId, previous: null };

    // Only an explicit second submission can replace an unused invitation.
    // Never change permissions once a provider has registered.
    if (convert) {
      const [previous] = await tx
        .select()
        .from(invites)
        .where(and(eq(invites.email, email), eq(invites.requestId, convert)))
        .for("update");
      if (!previous) return "pending" as const;
      const [changed] = await tx
        .update(invites)
        .set({
          ...values,
          requestId: crypto.randomUUID(),
          invitedAt: sql`now()`,
        })
        .where(
          and(
            eq(invites.email, email),
            isNull(invites.acceptedBy),
            // Ordinary invitations cannot be overwritten by another invitation.
            mode === "invite" ? eq(invites.createdByAdmin, true) : undefined,
          ),
        )
        .returning();
      if (changed) return { requestId: changed.requestId, previous };
    }
    return "pending" as const;
  });
}

export async function approved(db: Pick<Database, "select">, email: string) {
  const [row] = await db
    .select({ email: invites.email })
    .from(invites)
    .where(
      and(
        eq(invites.email, email),
        eq(invites.createdByAdmin, false),
        isNull(invites.acceptedBy),
      ),
    );
  return !!row;
}

// A signed creation event or local registration proves the directory ID,
// but an approved address alone never proves ownership for an admin grant.
// Direct creation uses the ID returned to the acting admin. Confirmation
// lets an admin verify a registrant or repair an interrupted setup.
export async function accept(
  db: Pick<Database, "transaction">,
  email: string,
  id: string,
  approval?: {
    requestId: string;
    method: "create" | "confirm";
    actor: Identity;
    role: Onboarding["role"];
  },
) {
  if (approval && !approval.actor.admin)
    throw new Error("Administrator required");
  return db.transaction(async (tx) => {
    if (approval) await identifyAdmin(tx, approval.actor);
    const [row] = await tx
      .select()
      .from(invites)
      .where(eq(invites.email, email))
      .for("update");
    if (!row || (row.acceptedBy && row.acceptedBy !== id)) return false;
    if (approval && row.requestId !== approval.requestId) return false;
    if (row.acceptedBy && !approval) return true;
    if (
      row.acceptedBy &&
      (!row.requestedAdmin ||
        row.grantConsumedAt ||
        approval?.method !== "confirm")
    )
      return false;
    if (!approval && row.createdByAdmin) return false;
    if (approval && row.requestedAdmin !== (approval.role === "admin"))
      return false;
    if (
      approval?.method === "create" &&
      (!row.createdByAdmin || row.invitedBy !== approval.actor.id)
    )
      return false;

    const [identity] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, id), eq(users.email, email)));
    if (!identity) return false;
    if (!row.acceptedBy) {
      await tx.insert(providers).values({ id }).onConflictDoNothing();
      await tx
        .update(invites)
        .set({ acceptedBy: id, acceptedAt: sql`now()` })
        .where(eq(invites.email, email));
    }
    if (approval && row.requestedAdmin)
      await tx.insert(administrators).values({ id }).onConflictDoNothing();
    return true;
  });
}

// Roll back only a definitive rejection. A timeout may mean the directory
// already created a login. Never overwrite a newer request or registered ID.
export async function undoRejectedCreation(
  db: Pick<Database, "transaction">,
  actor: Identity,
  email: string,
  reservation: {
    requestId: string;
    previous: typeof invites.$inferSelect | null;
  },
) {
  await db.transaction(async (tx) => {
    await identifyAdmin(tx, actor);
    const match = and(
      eq(invites.email, email),
      eq(invites.requestId, reservation.requestId),
      eq(invites.invitedBy, actor.id),
      eq(invites.createdByAdmin, true),
      isNull(invites.acceptedBy),
      sql`not exists (select 1 from ${users} where ${users.email} = ${email})`,
    );
    if (reservation.previous)
      await tx.update(invites).set(reservation.previous).where(match);
    else await tx.delete(invites).where(match);
  });
}
