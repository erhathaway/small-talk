import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
import { defineConfig } from "drizzle-kit";
import { z } from "zod";

export default defineConfig({
  dialect: "postgresql",
  schemaFilter: ["public", "neon_auth"],
  tablesFilter: [
    "administrators",
    "providers",
    "provider_invitations",
    "clients",
    "lab_documents",
    "lab_extractions",
    "result_corrections",
    "lab_audit",
    "pending_file_deletions",
    "development_identities",
    "access_audit",
    "schema_migrations",
    "user",
  ],
  out: "./.cache/introspection",
  dbCredentials: { url: z.url().parse(process.env.DATABASE_URL_UNPOOLED) },
});
