import { z } from "zod";
import { connect } from "../db/connection";
import {
  administrators,
  providers,
  clients,
  developmentIdentities,
} from "../generated/schema";
import { demoClientId } from "../types/auth";

const provider = z.uuid().parse(process.env.SEED_PROVIDER_ID);
const admin = z.uuid().parse(process.env.SEED_ADMIN_ID);
if (provider === admin) throw new Error("Use distinct synthetic accounts");
const db = connect(process.env.DATABASE_URL_UNPOOLED);
try {
  await db.transaction(async (tx) => {
    for (const [role, userId] of Object.entries({ admin, provider })) {
      await tx
        .insert(developmentIdentities)
        .values({ role, userId })
        .onConflictDoNothing();
    }
    const accounts = await tx.select().from(developmentIdentities);
    if (
      !accounts.some((a) => a.role === "admin" && a.userId === admin) ||
      !accounts.some((a) => a.role === "provider" && a.userId === provider)
    )
      throw new Error("Existing development accounts differ");
    await tx.insert(administrators).values({ id: admin }).onConflictDoNothing();
    await tx.insert(providers).values({ id: provider }).onConflictDoNothing();
    await tx
      .insert(clients)
      .values({
        id: demoClientId,
        providerId: provider,
        displayName: "Maya Chen",
      })
      .onConflictDoNothing();
  });
} finally {
  await db.$client.end();
}
