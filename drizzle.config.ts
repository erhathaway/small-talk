import { localUrl } from "./db/local";
import { defineConfig } from "drizzle-kit";
import { z } from "zod";

export default defineConfig({
  dialect: "postgresql",
  schemaFilter: ["public", "neon_auth"],
  tablesFilter: [
    "administrators",
    "providers",
    "protected_accounts",
    "provider_invitations",
    "clients",
    "ai_conversations",
    "ai_messages",
    "ai_research_jobs",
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
  dbCredentials: {
    url: z.url().parse(process.env.SMALL_TALK_PULL_URL || localUrl),
  },
});
