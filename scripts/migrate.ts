/** bun run db:migrate applies handwritten SQL locally. Pass --hosted for
 * the direct Neon connection. No uploads or model calls. */
import postgres from "postgres";
import { readdir, readFile } from "node:fs/promises";
import { databaseUrl, hosted } from "./database-target";

const migrations = new URL("../migrations/", import.meta.url);
const db = postgres(databaseUrl, {
  max: 1,
  // Repeating setup routinely finds the local identity and checksum tables.
  onnotice: (notice) => {
    if (notice.severity !== "NOTICE") console.warn(notice.message);
  },
});
try {
  await db.begin(async (sql) => {
    await sql`select pg_advisory_xact_lock(hashtext('small-talk:migrations'))`;
    if (!hosted) {
      const identity = new URL("../db/local-identity.sql", import.meta.url);
      await sql.unsafe(await readFile(identity, "utf8"));
    }
    await sql`create table if not exists schema_migrations(name text primary key, checksum text not null, applied_at timestamptz not null default now())`;
    for (const name of (await readdir(migrations))
      .filter((name) => /^\d+_.*\.sql$/.test(name))
      .sort()) {
      const source = await readFile(new URL(name, migrations), "utf8");
      const checksum = new Bun.CryptoHasher("sha256")
        .update(source)
        .digest("hex");
      const [applied] =
        await sql`select checksum from schema_migrations where name=${name}`;
      if (applied) {
        if (applied.checksum !== checksum)
          throw new Error(`Migration changed: ${name}`);
        continue;
      }
      await sql.unsafe(source);
      await sql`insert into schema_migrations(name,checksum) values(${name},${checksum})`;
      console.log(name);
    }
  });
} finally {
  await db.end();
}
