/**
 * bun run db:start | bun run db:stop
 * Keep the local cluster under .postgres across server restarts. Only the
 * checkout owner can reach the socket. No hosted credentials or paid calls.
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import { directory, maintenanceUrl } from "../db/local";

const data = join(directory, "data");
const action = process.argv[2];
if (action !== "start" && action !== "stop")
  throw new Error("Choose start or stop.");

// A machine can have several PostgreSQL versions on PATH. Check both tools
// before initdb creates a cluster that another major version cannot start.
// Keep stop available even when the developer is switching versions.
function checkTool(tool: string) {
  const path = Bun.which(tool);
  const hint = "Add PostgreSQL 18's bin directory to PATH. See README.md.";
  if (!path) throw new Error(`Missing ${tool}. ${hint}`);
  if (action === "stop") return;
  const version = Bun.spawnSync([path, "--version"]);
  const output = version.stdout.toString().trim();
  if (!version.success || !/\(PostgreSQL\) 18\b/.test(output))
    throw new Error(
      `Expected PostgreSQL 18 at ${path}, got "${output}". ${hint}`,
    );
}

checkTool("pg_ctl");
if (action === "start") checkTool("initdb");

function run(...cmd: string[]) {
  const result = Bun.spawnSync(cmd, { stdout: "inherit", stderr: "inherit" });
  if (!result.success)
    throw new Error(cmd[0] + " failed. Check " + directory + "/server.log");
}

const initialized = existsSync(join(data, "PG_VERSION"));
const running =
  initialized && Bun.spawnSync(["pg_ctl", "-D", data, "status"]).success;
if (action === "stop") {
  if (running) run("pg_ctl", "-D", data, "stop", "-m", "fast", "-w");
  process.exit(0);
}

// Socket paths are limited by the OS, including the .s.PGSQL.5432 suffix.
if (Buffer.byteLength(directory + "/.s.PGSQL.5432") >= 104)
  throw new Error(
    "Move this checkout to a shorter path for the PostgreSQL socket.",
  );
mkdirSync(directory, { recursive: true, mode: 0o700 });
if (statSync(directory).mode & 0o077)
  throw new Error(
    "The local database directory must be private. Run chmod 700 .postgres.",
  );
// Keep the session signing key private to this checkout across restarts.
const secret = join(directory, "auth-secret");
if (!existsSync(secret))
  writeFileSync(secret, randomBytes(32).toString("hex"), {
    flag: "wx",
    mode: 0o600,
  });
if (!initialized) {
  run(
    "initdb",
    "-D",
    data,
    "-U",
    "small_talk",
    "--encoding=UTF8",
    "--locale=C",
    "--auth-local=trust",
    "--auth-host=reject",
    "--set=listen_addresses=",
    "--set=port=5432",
  );
}
if (!running) {
  // pg_ctl passes -o through a shell. Quote paths including spaces and apostrophes.
  const socket = "'" + directory.replaceAll("'", "'\\''") + "'";
  run(
    "pg_ctl",
    "-D",
    data,
    "-l",
    join(directory, "server.log"),
    "-o",
    "-k " + socket,
    "start",
    "-w",
  );
}

// The maintenance database exists after initdb. A new application database
// is created only once, so restarting the app never resets clients or runs.
const sql = postgres(maintenanceUrl, {
  max: 1,
});
try {
  const [db] =
    await sql`select 1 from pg_database where datname = 'small_talk'`;
  if (!db) await sql`create database small_talk`;
} finally {
  await sql.end();
}
