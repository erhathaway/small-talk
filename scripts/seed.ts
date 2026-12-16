/**
 * Run bun run db:seed after migrations. Local accounts have fixed IDs.
 * With --hosted, SEED_ADMIN_ID and optional SEED_PROVIDER_ID must refer
 * to existing synthetic managed users on the target branch.
 * No model calls or uploads are made.
 */
import { databaseUrl, hosted } from "./database-target";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { connect } from "../db/connection";
import {
  userInNeonAuth,
  administrators,
  providers,
  clients,
  developmentIdentities,
} from "../generated/schema";
import { demoClientId } from "../types/auth";

const sampleClients = [
  { id: demoClientId, displayName: "Maya Chen" },
  { id: "5073076f-5722-4721-87ce-c453aa06aa88", displayName: "Amara Brooks" },
  { id: "ed16d0a3-b931-47d4-9a4a-9191bd6984d6", displayName: "Daniel Kim" },
  { id: "028edc0d-ad30-4ffd-8603-3ba2a7751ea2", displayName: "Elena García" },
  { id: "15bc8727-078f-45d5-9b3e-ece3f429a685", displayName: "James Okafor" },
  { id: "806e05c2-c9c7-422a-af43-106ffdedc4a2", displayName: "Nora Patel" },
  { id: "07cc7feb-ab13-47f1-aebf-6893f2d73566", displayName: "Oliver Reed" },
  { id: "a40ca707-58ce-4434-9758-cc4c4b5a95ea", displayName: "Zoe Martin" },
];

const provider = hosted
  ? z
      .uuid()
      .optional()
      .parse(process.env.SEED_PROVIDER_ID || undefined)
  : "a4850dec-8e67-47fe-a686-cf9037507078";
const admin = hosted
  ? z.uuid().parse(process.env.SEED_ADMIN_ID)
  : "6732ce05-522d-4cc3-a84f-c40e8478fa16";
if (provider === admin) throw new Error("Use distinct synthetic accounts");
const db = connect(databaseUrl);
try {
  await db.transaction(async (tx) => {
    // An existing role must still refer to the same managed user. Never
    // elevate a different account just because the seed settings changed.
    const accounts = [{ role: "admin", userId: admin }];
    if (provider) accounts.push({ role: "provider", userId: provider });
    if (!hosted) {
      await tx
        .insert(userInNeonAuth)
        .values(
          accounts.map(({ role, userId }) => ({
            id: userId,
            name: "Demo " + role,
            email: role + "@example.invalid",
            emailVerified: true,
          })),
        )
        .onConflictDoNothing();

      // Older demo checkouts have the same IDs but no password accounts.
      // Only initialize those two synthetic users, never reset a password.
      const { hashPassword } = await import("better-auth/crypto");
      // Move the provider first. In legacy checkouts that ID can still
      // own the admin email from before administrators became providers.
      for (const { role, userId } of accounts.toReversed()) {
        const existing = await tx.execute(sql`select 1 from neon_auth.account
          where "userId" = ${userId} and "providerId" = 'credential'`);
        if (existing.length) continue;
        const updated = await tx.execute(sql`update neon_auth."user"
          set email = ${role + "@example.invalid"}, name = ${"Demo " + role}
          where id = ${userId} and email like '%@example.invalid'
          returning id`);
        if (!updated.length)
          throw new Error(
            "Cannot restore the local " +
              role +
              " seed. Check whether another login already uses " +
              role +
              "@example.invalid. See local authentication in README.md. No account was reassigned.",
          );
        const password = await hashPassword("smalltalk-" + role);
        await tx.execute(sql`insert into neon_auth.account
          ("userId", "providerId", "accountId", password)
          values (${userId}, 'credential', ${userId}, ${password})
          on conflict do nothing`);
      }
      // Legacy checkouts can validate the reservation after both original
      // identities have moved to their current demo addresses.
      await tx.execute(
        sql`alter table neon_auth."user" validate constraint reserved_local_email`,
      );
    }
    const added = await tx
      .insert(developmentIdentities)
      .values(accounts)
      .onConflictDoNothing()
      .returning();
    const saved = await tx.select().from(developmentIdentities);
    for (const { role, userId } of accounts) {
      if (!saved.some((row) => row.role === role && row.userId === userId))
        throw new Error("Existing development accounts differ");
    }
    await tx
      .insert(providers)
      .values(accounts.map(({ userId }) => ({ id: userId })))
      .onConflictDoNothing();
    // A later setup run must respect an intentional demotion.
    if (added.some((row) => row.userId === admin))
      await tx
        .insert(administrators)
        .values({ id: admin })
        .onConflictDoNothing();

    // Re-running setup must never reassign a previous provider's clients.
    await tx
      .insert(clients)
      .values(sampleClients.map((client) => ({ ...client, providerId: admin })))
      .onConflictDoNothing();
  });
} finally {
  await db.$client.end();
}
