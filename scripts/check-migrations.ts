/**
 * bun run db:check-migrations [base revision, default origin/main]
 * Test the working tree against local, disposable PostgreSQL clusters.
 * Only the seed data is copied forward. No hosted access or paid calls.
 */
import { $ } from "bun";
import { strict as assert } from "node:assert";
import { cp, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { resolve, join } from "node:path";

const root = resolve(import.meta.dir, "..");
const base = process.argv[2] ?? "origin/main";
const sha = (
  await $`git rev-parse --verify --end-of-options ${base + "^{commit}"}`
    .cwd(root)
    .quiet()
)
  .text()
  .trim();
const files = [
  "package.json",
  "bun.lock",
  ".env.example",
  "scripts",
  "db",
  "migrations",
  "generated",
  "types",
];
// Use a short path because the Unix socket name has a platform length limit.
const scratch = await mkdtemp("/tmp/small-talk-");
const sql = async (query: string) =>
  (
    await $`psql -X -At -v ON_ERROR_STOP=1 -h ${join(scratch, ".postgres")} -U small_talk -d small_talk -c ${query}`.quiet()
  ).text();

// Include ownership so reassigning a client can't pass a count-only check.
const identities = `select role,user_id from development_identities order by role`;
const clients = `select id,provider_id,display_name from clients order by id`;
const history = `select name,checksum,applied_at from schema_migrations order by name`;

async function install() {
  // The root prepare hook builds the UI. Database checks only need packages.
  await $`bun install --frozen-lockfile --ignore-scripts`.cwd(scratch);
}

async function verifyFiles() {
  const expected = [];
  for (const name of (await readdir(join(root, "migrations"))).sort()) {
    if (!name.endsWith(".sql")) continue;
    assert.match(name, /^\d+_.+\.sql$/);
    const bytes = await readFile(join(root, "migrations", name));
    expected.push(
      name + "|" + new Bun.CryptoHasher("sha256").update(bytes).digest("hex"),
    );
  }
  assert.ok(expected.length);
  assert.equal(
    await sql(
      'select name,checksum from schema_migrations order by name collate "C"',
    ),
    expected.join("\n") + "\n",
  );
}

async function checkAuthDeletion() {
  console.log("Checking account deletion under a restricted Auth role");
  await $`psql -X -v ON_ERROR_STOP=1 -h ${join(scratch, ".postgres")} -U small_talk -d small_talk -f ${join(root, "scripts/check-auth-cascade.sql")}`;
}

async function stop() {
  await $`pg_ctl -D ${join(scratch, ".postgres/data")} stop -m fast -w`;
}

try {
  console.log("Seeding base revision", sha);
  await $`git archive ${sha} -- ${files} | tar -xf - -C ${scratch}`.cwd(root);
  await install();
  await $`bun run db:setup`.cwd(scratch);
  const before = [await sql(identities), await sql(clients)];
  assert.ok(
    before.every((rows) => rows.trim()),
    "Missing seed accounts or clients",
  );

  // Remove the base files first so deleted migrations cannot survive the copy.
  for (const file of files) {
    await rm(join(scratch, file), { recursive: true, force: true });
    await cp(join(root, file), join(scratch, file), { recursive: true });
  }
  await install();
  console.log("Upgrading seeded database");
  await $`bun run db:migrate`.cwd(scratch);
  await verifyFiles();
  await checkAuthDeletion();
  const applied = await sql(history);
  await $`bun run db:migrate`.cwd(scratch);
  assert.equal(
    await sql(history),
    applied,
    "Repeating migrations changed the ledger",
  );
  assert.deepEqual(
    [await sql(identities), await sql(clients)],
    before,
    "Upgrade changed seeded records",
  );

  await stop();
  await rm(join(scratch, ".postgres"), { recursive: true });
  console.log("Installing into empty database");
  await $`bun run db:setup`.cwd(scratch);
  await verifyFiles();
  await checkAuthDeletion();
} finally {
  // Do not remove the data directory if the server cannot be stopped.
  if (await Bun.file(join(scratch, ".postgres/data/postmaster.pid")).exists())
    await stop();
  await rm(scratch, { recursive: true, force: true });
}
