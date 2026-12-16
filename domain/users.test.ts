/** Run with REPORT_TEST_DATABASE_URL set to this checkout's private socket.
 * Use real directory foreign keys and triggers, then roll back all fixtures. */
import { expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { connect } from "../db/connection";
import { localUrl } from "../db/local";
import {
  accept,
  approveProvider,
  approved,
  undoRejectedCreation,
} from "./onboarding";
import { changeAccess, directoryTarget, listUsers } from "./users";
import { userAction } from "../types/auth";

test("deletion requires a specific account and typed confirmation", () => {
  const fields = {
    mode: "delete",
    email: "example@example.invalid",
    id: crypto.randomUUID(),
  };
  expect(userAction.safeParse(fields).success).toBe(false);
  expect(userAction.safeParse({ ...fields, confirm: "DELETE" }).success).toBe(
    true,
  );
});

test.skipIf(process.env.REPORT_TEST_DATABASE_URL !== localUrl)(
  "only the current request can grant access and demotion consumes prior approval",
  async () => {
    const db = connect(localUrl);
    const rollback = new Error("End synthetic test");
    try {
      await db.transaction(async (tx) => {
        async function identity(email: string) {
          const id = crypto.randomUUID();
          await tx.execute(
            sql`insert into neon_auth."user"(id,email,name,"emailVerified") values (${id},${email},'Test',false)`,
          );
          return id;
        }
        async function operator() {
          const id = await identity(crypto.randomUUID() + "@example.invalid");
          await tx.execute(sql`insert into providers values (${id})`);
          await tx.execute(sql`insert into administrators values (${id})`);
          return { id, provider: true, admin: true };
        }
        const actor = await operator(),
          verifier = await operator();
        const email = crypto.randomUUID() + "@example.invalid";
        const input = { mode: "invite", role: "admin", email } as const;
        const invite = await approveProvider(tx, actor, input);
        if (typeof invite === "string") throw new Error(invite);
        const direct = await approveProvider(
          tx,
          actor,
          { ...input, mode: "create" },
          invite.requestId,
        );
        if (typeof direct === "string") throw new Error(direct);
        expect(await approved(tx, email)).toBe(false);
        await undoRejectedCreation(tx, actor, email, direct);
        expect(await approved(tx, email)).toBe(true);
        expect(
          await changeAccess(tx, actor, {
            mode: "revoke",
            email,
            requestId: direct.requestId,
          }),
        ).toBe(false);
        const id = await identity(email);
        expect(await accept(tx, email, id)).toBe(true);
        expect(await accept(tx, email, id)).toBe(true);
        expect(
          await changeAccess(tx, actor, { mode: "promote", id, email }),
        ).toBe(false);
        const grant = {
          method: "confirm",
          actor: verifier,
          role: "admin",
          requestId: invite.requestId,
        } as const;
        expect(await accept(tx, email, id, grant)).toBe(true);
        const audit = await tx.execute(
          sql`select record->>'actor_id' as actor from access_audit where owner_id=${id} and operation='administrators.INSERT'`,
        );
        expect(audit[0].actor).toBe(verifier.id);
        expect(
          await changeAccess(tx, actor, { mode: "demote", id, email }),
        ).toBe(true);
        expect(await accept(tx, email, id, grant)).toBe(false);
        expect(
          (await listUsers(tx, actor)).find((u) => u.directoryId === id),
        ).toMatchObject({
          registered: true,
          admin: false,
          requestedAdmin: false,
        });
        expect(
          await directoryTarget(tx, actor, actor.id, email, true),
        ).toBeUndefined();
        expect(
          await directoryTarget(
            tx,
            { id, provider: true, admin: false },
            actor.id,
            email,
            true,
          ),
        ).toBeUndefined();
        const fresh = await approveProvider(tx, actor, {
          ...input,
          email: "new-" + email,
          mode: "create",
        });
        if (typeof fresh === "string") throw new Error(fresh);
        await undoRejectedCreation(tx, actor, "new-" + email, fresh);
        expect(
          (await listUsers(tx, actor)).some((u) => u.email === "new-" + email),
        ).toBe(false);
        throw rollback;
      });
    } catch (e) {
      if (e !== rollback) throw e;
    } finally {
      await db.$client.end();
    }
  },
);
