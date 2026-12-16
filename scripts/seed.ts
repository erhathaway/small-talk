import { z } from "zod";
import { connect } from "../db/connection";
import {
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
      .values(
        sampleClients.map((client) => ({ ...client, providerId: provider })),
      )
      .onConflictDoNothing();
  });
} finally {
  await db.$client.end();
}
