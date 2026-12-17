/** Run with REPORT_TEST_DATABASE_URL set to this checkout's private socket.
 * Use real directory foreign keys and triggers, then roll back all fixtures. */
import { expect, test } from "bun:test";
import { hashPassword } from "better-auth/crypto";
import { sql } from "drizzle-orm";
import { connect } from "../db/connection";
import { localUrl } from "../db/local";
import {
  accept,
  approveProvider,
  approved,
  undoRejectedCreation,
  recoverProvider,
} from "./onboarding";
import {
  deletionProtected,
  changeAccess,
  withDirectoryAdmin,
  listUsers,
} from "./users";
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
          const email = crypto.randomUUID() + "@example.invalid";
          const id = await identity(email);
          await tx.execute(sql`insert into providers values (${id})`);
          await tx.execute(sql`insert into administrators values (${id})`);
          return { id, email, provider: true, admin: true };
        }
        const actor = await operator(),
          verifier = await operator();
        // Hold the deletion gate on a second connection. Both users are
        // valid here, so only the concurrent operation can prevent dispatch.
        const target = {
          id: verifier.id,
          email: verifier.email,
          removing: true,
        };
        await db.transaction(async (other) => {
          await other.execute(
            sql`select pg_advisory_xact_lock(hashtext('small-talk:access-removal'))`,
          );
          expect(
            await changeAccess(tx, actor, {
              mode: "demote",
              id: verifier.id,
              email: verifier.email,
            }),
          ).toBe(false);
          expect(
            await withDirectoryAdmin(tx, actor, target, async () => true),
          ).toBeUndefined();
        });
        expect(
          await withDirectoryAdmin(tx, actor, target, async () => true),
        ).toBe(true);
        expect(await deletionProtected(tx, verifier.id)).toBe(false);
        await tx.execute(
          sql`insert into protected_accounts(provider_id) values (${verifier.id})`,
        );
        expect(await deletionProtected(tx, verifier.id)).toBe(true);
        expect(
          (await listUsers(tx, actor)).find(
            (row) => row.directoryId === verifier.id,
          )?.deletionProtected,
        ).toBe(true);
        await tx.execute(
          sql`delete from protected_accounts where provider_id = ${verifier.id}`,
        );
        const email = crypto.randomUUID() + "@example.invalid";
        const input = { mode: "invite", role: "admin", email } as const;
        const invite = await approveProvider(tx, actor, input);
        if (typeof invite === "string" || "pending" in invite)
          throw Error("Expected new invitation");
        const direct = await approveProvider(
          tx,
          actor,
          { ...input, mode: "create" },
          invite.requestId,
        );
        if (typeof direct === "string" || "pending" in direct)
          throw Error("Expected new invitation");
        expect(await approved(tx, email)).toBe(false);
        expect(await approved(tx, email, direct.requestId)).toBe(true);
        expect(await approved(tx, email, invite.requestId)).toBe(false);
        expect(await approved(tx, "other-" + email, direct.requestId)).toBe(
          false,
        );
        await undoRejectedCreation(tx, actor, email, direct);
        expect(await approved(tx, email)).toBe(true);
        expect(
          await changeAccess(tx, actor, {
            mode: "revoke",
            email,
            requestId: direct.requestId,
          }),
        ).toBe(false);
        const hash = await hashPassword(crypto.randomUUID());
        const id = await identity(email);
        await tx.execute(
          sql`insert into neon_auth.account ("userId","accountId","providerId",password) values (${id},${id},'credential',${hash})`,
        );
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
        // A request that already loaded an actor must still stop if the
        // grant was removed while the browser was submitting its form.
        const dispatch = async () => {
          throw Error("Directory call should not have run");
        };
        expect(
          await withDirectoryAdmin(
            tx,
            actor,
            { id: actor.id, email },
            dispatch,
          ),
        ).toBeUndefined();
        expect(
          await withDirectoryAdmin(
            tx,
            { id, admin: true, provider: true },
            { id: actor.id, email },
            dispatch,
          ),
        ).toBeUndefined();

        const revoked = { ...input, email: "revoked-" + email };
        const old = await approveProvider(tx, actor, revoked);
        if (typeof old === "string" || "pending" in old)
          throw Error("Expected new invitation");
        expect(
          await changeAccess(tx, actor, {
            mode: "revoke",
            email: revoked.email,
            requestId: old.requestId,
          }),
        ).toBe(true);
        expect(
          await approveProvider(
            tx,
            actor,
            { ...revoked, mode: "create" },
            old.requestId,
          ),
        ).toBe("stale");
        expect(await approved(tx, revoked.email)).toBe(false);
        // Simulate Auth finishing a previously approved signup after revocation.
        const orphan = await identity(revoked.email);
        expect(await accept(tx, revoked.email, orphan)).toBe(false);
        expect(await recoverProvider(tx, actor, id, revoked.email)).toBe(false);
        expect(await recoverProvider(tx, actor, orphan, revoked.email)).toBe(
          false,
        );
        await tx.execute(
          sql`insert into neon_auth.account ("userId","accountId","providerId") values (${orphan},${orphan},'credential')`,
        );
        expect(await recoverProvider(tx, actor, orphan, revoked.email)).toBe(
          false,
        );
        await tx.execute(
          sql`update neon_auth.account set password=${hash} where "userId"=${orphan}`,
        );
        expect(await recoverProvider(tx, actor, orphan, revoked.email)).toBe(
          true,
        );
        expect(await recoverProvider(tx, actor, orphan, revoked.email)).toBe(
          false,
        );
        expect(
          (await listUsers(tx, actor)).find(
            (row) => row.directoryId === orphan,
          ),
        ).toMatchObject({
          admin: false,
          registered: true,
          requestedAdmin: false,
        });

        // The operator can lose their grant in the gap between reservation
        // and dispatch. Undo the rejected attempt without reauthorizing them.
        const converter = await operator();
        const originalIssuer = await operator();
        const rollbackEmail = "rollback-" + email;
        const original = await approveProvider(tx, originalIssuer, {
          ...input,
          email: rollbackEmail,
        });
        if (typeof original === "string" || "pending" in original)
          throw Error("Expected initial approval");
        const replacement = await approveProvider(
          tx,
          converter,
          { ...input, mode: "create", email: rollbackEmail },
          original.requestId,
        );
        if (typeof replacement === "string" || "pending" in replacement)
          throw Error("Expected replacement");
        await tx.execute(
          sql`delete from administrators where id=${converter.id}`,
        );
        await tx.execute(
          sql`delete from neon_auth."user" where id=${originalIssuer.id}`,
        );
        expect(
          await withDirectoryAdmin(
            tx,
            converter,
            { requestId: replacement.requestId, email: rollbackEmail },
            dispatch,
          ),
        ).toBeUndefined();
        await undoRejectedCreation(tx, converter, rollbackEmail, replacement);
        expect(await approved(tx, rollbackEmail)).toBe(true);
        const newConverter = await operator();
        const retry = await approveProvider(
          tx,
          newConverter,
          { ...input, mode: "create", email: rollbackEmail },
          original.requestId,
        );
        if (typeof retry === "string" || "pending" in retry)
          throw Error("Expected another conversion");
        await tx.execute(
          sql`delete from neon_auth."user" where id=${newConverter.id}`,
        );
        await undoRejectedCreation(tx, newConverter, rollbackEmail, retry);
        expect(await approved(tx, rollbackEmail)).toBe(true);

        const incompleteEmail = "incomplete-" + email;
        const incomplete = await approveProvider(tx, actor, {
          ...input,
          email: incompleteEmail,
        });
        if (typeof incomplete === "string" || "pending" in incomplete)
          throw Error("Expected approval");
        const incompleteId = await identity(incompleteEmail);
        expect(
          await changeAccess(tx, actor, {
            mode: "revoke",
            email: incompleteEmail,
            requestId: incomplete.requestId,
          }),
        ).toBe(true);
        expect(await approved(tx, incompleteEmail)).toBe(false);
        expect(
          (await listUsers(tx, actor)).find(
            (row) => row.directoryId === incompleteId,
          ),
        ).toMatchObject({
          registered: false,
          requestId: null,
          hasCredential: false,
        });
        const issuer = await operator();
        const later = "later-" + email;
        await approveProvider(tx, issuer, { ...input, email: later });
        await tx.execute(sql`delete from administrators where id=${issuer.id}`);
        expect(
          await withDirectoryAdmin(tx, issuer, { id, email }, dispatch),
        ).toBeUndefined();
        const laterId = await identity(later);
        expect(await accept(tx, later, laterId)).toBe(true);
        const history = await tx.execute(
          sql`select owner_id from access_audit where operation='provider_invitations.UPDATE' and record->>'accepted_by'=${laterId}`,
        );
        expect(history[0].owner_id).toBe(issuer.id);
        const fresh = await approveProvider(tx, actor, {
          ...input,
          email: "new-" + email,
          mode: "create",
        });
        if (typeof fresh === "string" || "pending" in fresh)
          throw Error("Expected new invitation");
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

test.skipIf(process.env.REPORT_TEST_DATABASE_URL !== localUrl)(
  "a deleted seed address stays reserved for its original ID",
  async () => {
    const db = connect(localUrl);
    try {
      // A conflicting INSERT would otherwise be rejected by the unique email
      // index. Check the reservation constraint itself without dropping a seed.
      await expect(
        db.transaction(async (tx) => {
          await tx
            .execute(
              sql`insert into neon_auth."user"(id,email,name,"emailVerified") values (gen_random_uuid(),'provider@example.invalid','Test',false) on conflict do nothing`,
            )
            .catch((e) => {
              throw e.cause ?? e;
            });
          throw Error("A seed address was not reserved");
        }),
      ).rejects.toThrow("reserved_local_email");
    } finally {
      await db.$client.end();
    }
  },
);
