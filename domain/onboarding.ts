/**
 * Small Talk owns access to the workspace. Better Auth owns passwords.
 * An approval can be claimed exactly once by the matching directory ID.
 */
import { identifyAdmin, hasCredential } from "./users";
import { and, eq, isNull, sql, inArray } from "drizzle-orm";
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
    // A conversion can only replace the exact request shown to the operator.
    // Falling through to INSERT would resurrect an invitation another admin revoked.
    if (convert) {
      const [previous] = await tx
        .select()
        .from(invites)
        .where(and(eq(invites.email, email), eq(invites.requestId, convert)))
        .for("update");
      if (!previous || previous.acceptedBy) return "stale" as const;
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
      return changed
        ? { requestId: changed.requestId, previous }
        : ("stale" as const);
    }
    const [newRow] = await tx
      .insert(invites)
      .values({ email, ...values })
      .onConflictDoNothing()
      .returning();
    if (newRow) return { requestId: newRow.requestId, previous: null };
    const [pending] = await tx
      .select({
        email: invites.email,
        requestId: invites.requestId,
        createdByAdmin: invites.createdByAdmin,
      })
      .from(invites)
      .where(and(eq(invites.email, email), isNull(invites.acceptedBy)));
    return pending ? { pending } : ("stale" as const);
  });
}

// A directory request marker correlates the blocking webhook with one
// reservation. It never authorizes a profile or a role. Only the authenticated
// caller of admin/create-user can finish direct creation with the returned ID.
export async function approved(
  db: Pick<Database, "select">,
  email: string,
  creationRequestId?: string,
) {
  const [row] = await db
    .select({ email: invites.email })
    .from(invites)
    .where(
      and(
        eq(invites.email, email),
        creationRequestId
          ? and(
              eq(invites.createdByAdmin, true),
              eq(invites.requestId, creationRequestId),
            )
          : eq(invites.createdByAdmin, false),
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
      .where(
        and(
          eq(users.id, id),
          eq(users.email, email),
          approval?.method === "confirm" ? hasCredential : undefined,
        ),
      );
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
    // This is compensation for the original actor's failed request. Even
    // after demotion, restore only that exact unused reservation.
    await tx.execute(
      sql`select set_config('small_talk.actor', ${actor.id}, true)`,
    );
    // Take parent locks in the same order as account deletion. The audit
    // owner references the login, and the issuer references its profile.
    // A deleted actor leaves a null issuer on their exact reservation.
    const { previous } = reservation;
    const ids = previous?.invitedBy
      ? [actor.id, previous.invitedBy]
      : [actor.id];
    await tx
      .select({ id: users.id })
      .from(users)
      .where(inArray(users.id, ids))
      .orderBy(users.id)
      .for("key share");
    const surviving = await tx
      .select({ id: providers.id })
      .from(providers)
      .where(inArray(providers.id, ids))
      .orderBy(providers.id)
      .for("key share");
    const match = and(
      eq(invites.email, email),
      eq(invites.requestId, reservation.requestId),
      surviving.some((row) => row.id === actor.id)
        ? eq(invites.invitedBy, actor.id)
        : isNull(invites.invitedBy),
      eq(invites.createdByAdmin, true),
      isNull(invites.acceptedBy),
      sql`not exists (select 1 from ${users} where ${users.email} = ${email})`,
    );
    if (!previous) {
      await tx.delete(invites).where(match);
      return;
    }
    const issuer = surviving.find((row) => row.id === previous.invitedBy);
    await tx
      .update(invites)
      .set({ ...previous, invitedBy: issuer?.id ?? null })
      .where(match);
  });
}

// Auth may finish signup after an invitation was revoked. A signed-in admin
// can issue a fresh approval for this exact login after checking ownership.
// Never reuse the old permissions or repair by email alone.
export async function recoverProvider(
  db: Pick<Database, "transaction">,
  actor: Identity,
  id: string,
  email: string,
) {
  if (actor.id === id) return false;
  return db.transaction(async (tx) => {
    await identifyAdmin(tx, actor);
    const [identity] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, id), eq(users.email, email), hasCredential))
      .for("update");
    if (!identity) return false;
    const [existing] = await tx
      .select()
      .from(providers)
      .where(eq(providers.id, id));
    if (existing) return false;
    const [request] = await tx
      .insert(invites)
      .values({ email, invitedBy: actor.id })
      .onConflictDoNothing()
      .returning();
    if (!request) return false;
    await tx.insert(providers).values({ id });
    await tx
      .update(invites)
      .set({ acceptedBy: id, acceptedAt: sql`now()` })
      .where(eq(invites.email, email));
    return true;
  });
}
