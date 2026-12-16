/**
 * The admin index contains only runs started by this app. CLI drafts and
 * experiments have their own layouts. Never accept a path or SDK execution
 * ID from a browser, even on an authenticated route.
 */
import { join } from "node:path";
import { error } from "@sveltejs/kit";
import { dev } from "$app/env";
import { getRun } from "workflow/api";
import {
  extractionRun,
  runId,
  completion,
  execution,
} from "../../../../types/extraction-run";
import {
  exists,
  read,
  recordNames,
} from "../../../../workflow/extract-lab-results-from-pdf/artifacts";

const root = dev
  ? join(process.cwd(), "outputs/admin-extractions")
  : "admin-extractions";
export const index = join(root, "index");
export const directory = (id: string) => join(root, "runs", runId.parse(id));

export function authorize(locals: App.Locals) {
  if (!locals.user?.admin) error(403, "Administrator access required.");
  if (!dev && !process.env.BLOB_READ_WRITE_TOKEN)
    error(503, "Connect a private Vercel Blob store to use extractions.");
  return locals.user;
}

export async function record(id: string) {
  if (!runId.safeParse(id).success) error(404, "Run not found.");
  const path = join(index, id + ".json");
  if (!(await exists(path))) error(404, "Run not found.");
  return extractionRun.parse(await read(path));
}

export async function history() {
  const names = await recordNames(index);
  const runs = await Promise.all(
    names
      .filter((n) => n.endsWith(".json"))
      .map(async (filename) => {
        const item = extractionRun.parse(await read(join(index, filename)));
        const dir = directory(item.id);
        const child = (await exists(join(dir, "execution.json")))
          ? execution.parse(await read(join(dir, "execution.json")))
          : null;
        const summary = (await exists(join(dir, "completed.json")))
          ? completion.parse(await read(join(dir, "completed.json")))
          : null;
        // The saved result outlives the SDK's execution history. Query only
        // unfinished jobs, including queued children of a batch.
        let status = "completed";
        if (!summary) {
          try {
            const state = await getRun(child?.id ?? item.launchId).status;
            status =
              state === "pending" || state === "running"
                ? child
                  ? "running"
                  : "queued"
                : "failed";
          } catch {
            status = "unavailable";
          }
        }
        const {
          id,
          created,
          name,
          fixture,
          models,
          visualModel,
          pageConcurrency,
          concurrency,
        } = item;
        return {
          id,
          created,
          name,
          fixture,
          models,
          visualModel,
          pageConcurrency,
          concurrency,
          status,
          started: child?.started,
          executionId: child?.id,
          summary,
        };
      }),
  );
  return runs.sort((a, b) => b.created.localeCompare(a.created));
}
