/**
 * Set REPORT_TEST_DATABASE_URL to a disposable local Postgres connection.
 * Run with bun test domain/reports.test.ts. A unique schema stands in for
 * the application and managed directory. No network models or Blob calls.
 */
import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { readdir } from "node:fs/promises";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { saveClient, deleteClient } from "./clients";
import { listClients } from "./access";
import { aiConversations } from "./ai-conversations";
import { clientReports } from "./reports";
import {
  bindExecution,
  finishExtraction,
  cleanDeletedFiles,
  queuedUploads,
  writeIfOwned,
} from "./extraction-jobs";
import { pdfJob } from "../types/pdf-workflow";
import { clientProfile } from "../types/client";

const url = process.env.REPORT_TEST_DATABASE_URL;

test("an empty client profile is valid and a custom field needs a label", () => {
  expect(clientProfile.parse({ displayName: " ", context: {} })).toEqual({
    displayName: "",
    context: { fields: [] },
  });
  expect(
    clientProfile.safeParse({
      displayName: "",
      context: { fields: [{ label: "", value: "test" }] },
    }).success,
  ).toBe(false);
});

test.skipIf(!url)(
  "provider isolation, immutable results, late writes and deletion cascades",
  async () => {
    const schema = "reports_" + randomUUID().replaceAll("-", "");
    const sql = postgres(url!, {
      max: 4,
      prepare: false,
      connection: { search_path: schema },
      onnotice: () => {},
    });
    try {
      await sql`create schema ${sql(schema)}`;
      await sql`create table "user"(id uuid primary key)`;
      const legacyAdmin = randomUUID();
      const folder = new URL("../migrations/", import.meta.url);
      for (const name of (await readdir(folder))
        .filter((n) => n.endsWith(".sql"))
        .sort()) {
        // Reproduce a database that already contains an admin-only login.
        if (name === "0005_administrators_are_providers.sql") {
          await sql`insert into "user" values (${legacyAdmin})`;
          await sql`insert into administrators values (${legacyAdmin})`;
        }
        const migration = await Bun.file(new URL(name, folder)).text();
        await sql.unsafe(migration.replaceAll('neon_auth."user"', '"user"'));
      }
      const db = drizzle(sql);
      expect(
        await sql`select id from providers where id=${legacyAdmin}`,
      ).toHaveLength(1);
      await expect(
        Promise.resolve(sql`delete from "user" where id=${legacyAdmin}`),
      ).rejects.toThrow("Keep at least one administrator");
      const user = { id: randomUUID(), provider: true, admin: false };
      const other = { ...user, id: randomUUID(), admin: true };
      await sql`insert into "user" values (${user.id}),(${other.id})`;
      await expect(
        Promise.resolve(sql`insert into administrators values (${other.id})`),
      ).rejects.toThrow("foreign key");
      await sql`insert into providers select id from "user" on conflict do nothing`;
      await sql`insert into administrators values (${other.id})`;
      await sql`delete from "user" where id=${legacyAdmin}`;
      expect(await sql`select id from administrators`).toHaveLength(1);
      const profile = { displayName: "Test", context: { fields: [] } };
      const a = (await saveClient(db, user, profile))!;
      const b = (await saveClient(db, user, profile))!;
      const c = (await saveClient(db, other, profile))!;
      // Admin access permits invitation management, never cross-client writes.
      expect(await saveClient(db, other, profile, a.id)).toBeUndefined();
      expect(await deleteClient(db, other, a.id)).toBeUndefined();
      const reports = clientReports(db, user, a.id);
      const file = {
        filename: "demo.pdf",
        sha256: "a".repeat(64),
        storage: "local" as const,
      };
      const first = (await reports.upload(file))!;
      const second = (await reports.upload(file))!;
      expect(first.duplicate).toBe(false);
      expect(second.duplicate).toBe(true);
      const uploads = await reports.list();
      expect(uploads.find((v) => v.id === first.run.id)?.duplicate).toBe(false);
      expect(uploads.find((v) => v.id === second.run.id)?.duplicate).toBe(true);
      const { document, run } = first;
      await bindExecution(db, run.id, "completed-run");
      for (const scope of [
        clientReports(db, other, a.id),
        clientReports(db, user, b.id),
      ]) {
        expect(await scope.find(run.id)).toBeUndefined();
        expect(await scope.remove(document.id)).toBeUndefined();
        expect(await scope.reprocess(document.id)).toBeUndefined();
      }
      expect(await clientReports(db, other, a.id).upload(file)).toBeUndefined();
      expect(await bindExecution(db, run.id, "completed-run")).toBe(true);
      expect(await bindExecution(db, run.id, "stray-run")).toBe(false);
      await reports.expireUnstarted("local");
      expect((await reports.find(second.run.id)).status).toBe("processing");
      await sql`update lab_extractions set created_at=now()-interval '10 minutes'`;
      await reports.expireUnstarted("blob");
      await clientReports(db, other, a.id).expireUnstarted("local");
      expect((await reports.find(second.run.id)).status).toBe("processing");
      await reports.expireUnstarted("local");
      expect((await reports.find(second.run.id)).status).toBe("failed");
      expect(await bindExecution(db, second.run.id, "late-run")).toBe(false);
      expect(
        (await listClients(db, user)).find((row) => row.id === a.id)?.pdfCount,
      ).toBe(0);
      const job = pdfJob.parse({
        file: "demo.pdf",
        dir: "demo",
        models: ["1", "2", "3"],
        visualModel: "4",
        source: { mode: "live" },
        documentId: document.id,
        sha256: file.sha256,
        extraction: { id: run.id, version: 1 },
      });
      const missing = { status: "missing" };
      const date = { original: missing };
      const report = {
        id: "report",
        laboratory: missing,
        accession: missing,
        reported: date,
        patient: {
          name: missing,
          dob: date,
          sex: missing,
          identifier: missing,
        },
        orderingProvider: missing,
        reportStatus: missing,
        sources: [],
        collections: [
          {
            id: "collection",
            collected: date,
            specimenId: missing,
            specimenType: missing,
            fasting: missing,
            panels: [
              {
                id: "panel",
                name: missing,
                observations: [
                  {
                    id: "obs",
                    role: "current",
                    name: missing,
                    value: missing,
                    unit: missing,
                    referenceRange: missing,
                    flag: missing,
                  },
                ],
              },
            ],
          },
        ],
      };
      const result = {
        documentId: document.id,
        extractionVersion: 1,
        sha256: file.sha256,
        pageCount: 1,
        reports: [report],
      };
      await finishExtraction(db, job, null);
      await finishExtraction(db, job, "stray-run");
      await finishExtraction(db, job, "stray-run", result);
      expect((await reports.find(run.id)).status).toBe("processing");
      await finishExtraction(db, job, "completed-run", result);
      expect(await reports.markInterrupted(run.id, "completed-run")).toBe(
        false,
      );
      await finishExtraction(db, job, "completed-run");
      expect((await reports.find(run.id)).status).toBe("ready");
      const change = {
        extractionId: run.id,
        observationId: "obs",
        value: "<0.01",
        reason: "Checked PDF",
      };
      expect(
        await clientReports(db, other, a.id).correct(change),
      ).toBeUndefined();
      expect(
        await reports.correct({ ...change, observationId: "bad" }),
      ).toBeUndefined();
      await reports.correct(change);
      await expect(
        Promise.resolve(sql`delete from lab_extractions where id=${run.id}`),
      ).rejects.toThrow("immutable");
      await reports.correct({ ...change, value: "0.010" });
      await expect(
        Promise.resolve(sql`update result_corrections set value='bad'`),
      ).rejects.toThrow("immutable");
      await expect(
        Promise.resolve(sql`delete from result_corrections`),
      ).rejects.toThrow("immutable");
      await expect(
        Promise.resolve(
          sql`update lab_extractions set status='failed',result=null where id=${run.id}`,
        ),
      ).rejects.toThrow("immutable");
      const versions = await Promise.all([
        reports.reprocess(document.id),
        reports.reprocess(document.id),
      ]);
      expect(versions.filter(Boolean)).toHaveLength(1);
      const interrupted = versions.find(Boolean)!.run;
      expect(interrupted.version).toBe(2);
      await bindExecution(db, interrupted.id, "cancelled-run");
      expect(await reports.markInterrupted(interrupted.id, "wrong-run")).toBe(
        false,
      );
      expect(
        await clientReports(db, other, a.id).markInterrupted(
          interrupted.id,
          "cancelled-run",
        ),
      ).toBe(false);
      expect(
        await clientReports(db, user, b.id).markInterrupted(
          interrupted.id,
          "cancelled-run",
        ),
      ).toBe(false);
      expect(
        await reports.markInterrupted(interrupted.id, "cancelled-run"),
      ).toBe(true);
      expect((await reports.find(interrupted.id)).status).toBe("failed");
      const third = (await reports.reprocess(document.id))!.run;
      expect(third.version).toBe(3);

      // A failed retry and a pending replacement leave the last completed
      // reading visible. Corrections stay with the version they belong to.
      const overview = await reports.overview();
      expect(overview).toHaveLength(1);
      expect(overview[0].id).toBe(run.id);
      expect(overview[0].corrections.get("obs")).toBe("0.010");
      expect(await clientReports(db, other, a.id).overview()).toEqual([]);
      await bindExecution(db, third.id, "replacement");
      await finishExtraction(
        db,
        { ...job, extraction: { id: third.id, version: 3 } },
        "replacement",
        { ...result, extractionVersion: 3 },
      );
      const replacement = await reports.overview();
      expect(replacement).toHaveLength(1);
      expect(replacement[0].id).toBe(third.id);
      expect(replacement[0].corrections.size).toBe(0);
      expect((await reports.history(run.id)).map((e) => e.value)).toEqual([
        "0.010",
        "<0.01",
      ]);
      // Both copies now have completed results, including two versions
      // of the first upload. The directory still shows one unique PDF.
      const copy = (await reports.reprocess(second.document.id))!.run;
      await bindExecution(db, copy.id, "copy");
      await finishExtraction(
        db,
        {
          ...job,
          documentId: second.document.id,
          extraction: { id: copy.id, version: copy.version },
        },
        "copy",
        {
          ...result,
          documentId: second.document.id,
          extractionVersion: copy.version,
        },
      );
      await aiConversations(db, user, a.id).create();
      await aiConversations(db, user, a.id).create();
      const directory = await listClients(db, user);
      expect(directory).toHaveLength(2);
      expect(directory.find((row) => row.id === a.id)).toMatchObject({
        chatCount: 2,
        pdfCount: 1,
      });
      expect(directory.find((row) => row.id === b.id)).toMatchObject({
        chatCount: 0,
        pdfCount: 0,
      });
      const duplicates = (await reports.list()).filter((v) => v.duplicate);
      expect(duplicates.map((v) => v.id)).toEqual([copy.id, second.run.id]);
      await reports.remove(document.id);
      expect(await reports.list()).toMatchObject([
        { id: copy.id, duplicate: false },
        { id: second.run.id, duplicate: false },
      ]);
      expect(await reports.history(run.id)).toHaveLength(0);
      expect(
        await writeIfOwned(db, document.id, async () => {
          throw Error("late write");
        }),
      ).toBe(false);
      await finishExtraction(db, job, "completed-run", result);
      expect(await reports.find(run.id)).toBeUndefined();
      await deleteClient(db, user, a.id);
      expect(
        await sql`select id from lab_audit where client_id=${a.id}`,
      ).toHaveLength(0);
      await expect(
        cleanDeletedFiles(db, "local", async () => {
          throw Error("offline");
        }),
      ).rejects.toThrow("queued for deletion");
      expect(await sql`select * from pending_file_deletions`).toHaveLength(2);
      const cleaned: string[] = [];
      expect(
        await cleanDeletedFiles(
          db,
          "local",
          async (id) => {
            if (id !== document.id) throw Error("unrelated failure");
            cleaned.push(id);
          },
          [document.id],
        ),
      ).toBe(1);
      await cleanDeletedFiles(db, "local", async (id) => {
        cleaned.push(id);
      });
      expect(cleaned.sort()).toEqual([document.id, second.document.id].sort());
      // Exercise the longest cascade with a corrected observation still
      // present. Deleting the user must allow what a direct DELETE cannot.
      const remaining = clientReports(db, user, b.id);
      const last = (await remaining.upload(file))!;
      await bindExecution(db, last.run.id, "cascade");
      await finishExtraction(
        db,
        {
          ...job,
          documentId: last.document.id,
          extraction: { id: last.run.id, version: 1 },
        },
        "cascade",
        { ...result, documentId: last.document.id },
      );
      expect(
        await remaining.correct({ ...change, extractionId: last.run.id }),
      ).toBeDefined();
      // The final upload was absent when account deletion started. Its
      // cleanup failure must still reach the caller after the cascade.
      const late = (await remaining.upload(file))!;
      await sql`delete from "user" where id=${user.id}`;
      const affected = await queuedUploads(db, { providerId: user.id });
      expect(affected.map((item) => item.id).sort()).toEqual(
        [last.document.id, late.document.id].sort(),
      );
      expect(await queuedUploads(db, { providerId: other.id })).toHaveLength(0);
      expect(
        await queuedUploads(db, { providerId: user.id, clientId: a.id }),
      ).toHaveLength(0);
      await expect(
        cleanDeletedFiles(
          db,
          "local",
          async (id) => {
            if (id === late.document.id) throw new Error("offline");
          },
          affected.map((item) => item.id),
        ),
      ).rejects.toThrow("queued for deletion");
      expect(await sql`select * from result_corrections`).toHaveLength(0);
      expect(await sql`select * from lab_documents`).toHaveLength(0);
      expect(
        await sql`select * from access_audit where owner_id=${user.id}`,
      ).toHaveLength(0);
      expect(await sql`select * from pending_file_deletions`).toHaveLength(1);
      expect((await sql`select id from clients`).map((r) => r.id)).toEqual([
        c.id,
      ]);
    } finally {
      await sql`drop schema if exists ${sql(schema)} cascade`;
      await sql.end();
    }
  },
);
