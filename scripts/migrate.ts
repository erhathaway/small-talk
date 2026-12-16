import postgres from "postgres";
import { readdir, readFile } from "node:fs/promises";
import { z } from "zod";

const migrations = new URL("../migrations/", import.meta.url);
const db = postgres(z.url().parse(process.env.DATABASE_URL_UNPOOLED), {
  max: 1,
});
try {
  await db.begin(async (sql) => {
    await sql`select pg_advisory_xact_lock(hashtext('small-talk:migrations'))`;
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
