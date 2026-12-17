// Resolve live data inside durable steps. A refresh deliberately reads
// Postgres again, even when this turn already has an overview.
import { tool } from "ai";
import { z } from "zod";
import { workerDatabase } from "../../../db/connection";
import { aiClientRead } from "../../../domain/ai-client";
import { aiRepeatableTool } from "./execution";

export async function aiReadContext(
  thread: string,
  read: Parameters<typeof aiClientRead>[2],
  selected?: string,
) {
  "use step";
  return aiClientRead(workerDatabase(), thread, read, selected);
}
export function aiClientTools(thread: string, selected?: string) {
  function refresh(
    read: Parameters<typeof aiClientRead>[2],
    description: string,
  ) {
    return tool({
      description,
      inputSchema: z.strictObject({}),
      execute: aiRepeatableTool(
        async () => aiReadContext(thread, read, selected),
        true,
      ),
    });
  }
  return {
    aiGetClient: refresh(
      "profile",
      "Refresh the client's profile and demographics.",
    ),
    aiGetClientContext: refresh(
      "context",
      "Refresh provider context and custom fields.",
    ),
    aiRefreshClientOverview: refresh(
      "overview",
      "Read a fresh overview, notes and complete lab inventory.",
    ),
    aiListLabs: refresh(
      "labs",
      "Refresh uploaded labs, versions, report IDs, panels and collection dates.",
    ),
    aiListNotes: refresh("notes", "Read all current provider notes."),
    aiGetNote: tool({
      description: "Retrieve the provider's profile note.",
      inputSchema: z.strictObject({ id: z.literal("profile") }),
      execute: aiRepeatableTool(
        async () => aiReadContext(thread, "note"),
        true,
      ),
    }),
  };
}
