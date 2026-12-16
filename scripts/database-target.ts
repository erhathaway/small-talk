// Migrations, seeding and introspection must not follow a hosted URL left in
// .env.local by a deployment tool. Require an explicit target for each command.
import { z } from "zod";
import { localUrl } from "../db/local";

const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== "--hosted"))
  throw new Error("Run without arguments for local Postgres or use --hosted.");
export const hosted = args[0] === "--hosted";
export const databaseUrl = hosted
  ? z.url().parse(process.env.DATABASE_URL_UNPOOLED)
  : localUrl;
