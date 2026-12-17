/** The URL selects a version, never an owner. Server actions validate the
 * current provider and client again even when the browser has stale data. */
import { dev } from "$app/env";
import { error, fail, redirect } from "@sveltejs/kit";
import { getRun } from "workflow/api";
import { z } from "zod";
import { aiConversations } from "../../../../../../../domain/ai-conversations";
import { getClient } from "../../../../../../../domain/access";
import { saveClient, deleteClient } from "../../../../../../../domain/clients";
import { clientReports } from "../../../../../../../domain/reports";
import {
  clientContext,
  clientProfile,
  correction,
  newDocument,
  maxPdfBytes,
} from "../../../../../../../types/client";
import { join } from "node:path";
import {
  fixtures,
  fixturePdf,
} from "../../../../../lib/server/labcorp-samples";
import {
  read,
  hash,
  exists,
  reportDirectory,
} from "../../../../../../../workflow/extract-lab-results-from-pdf/artifacts";
import { database } from "../../../../../lib/server/database";
import { cleanup, launch } from "../../../../../lib/server/provider-reports";
import {
  pageWarnings,
  fieldWarnings,
} from "../../../../../lib/server/provider-review";
import { reportTable } from "../../../../../lib/server/extraction-results";
import type { Actions, PageServerLoad, RequestEvent } from "./$types";

async function open({ locals, params }: RequestEvent) {
  const user = locals.user;
  if (!user?.provider) error(403);
  if (!z.uuid().safeParse(params.clientId).success) error(404);
  const db = database();
  const client = await getClient(db, user, params.clientId);
  if (!client) error(404);
  return { db, client, user, reports: clientReports(db, user, client.id) };
}

// A storage outage is different from a missing file. Keep history and
// removal available, and avoid asking someone to upload a second copy.
async function originalStatus(documentId: string) {
  try {
    const path = join(reportDirectory(documentId, dev), "original.pdf");
    return (await exists(path)) ? "available" : "missing";
  } catch {
    return "unavailable";
  }
}

export const load: PageServerLoad = async (event) => {
  const { client, reports, db, user } = await open(event);
  // The database is authoritative for saved results. An SDK cancellation
  // can bypass the workflow's catch block, leaving Reprocess disabled.
  // After binding, only explicit SDK failures or cancellation justify
  // marking a pending version failed here.
  const storageHere = dev ? "local" : "blob";
  let history = await reports.list();
  if (
    history.some(
      (row) =>
        row.status === "processing" &&
        !row.executionId &&
        row.storage === storageHere,
    )
  ) {
    await reports.expireUnstarted(storageHere);
    history = await reports.list();
  }
  const versions = await Promise.all(
    history.map(async ({ executionId, storage, ...row }) => {
      // A stored PDF can outlive a failed launch. Keep the SDK identifier
      // private while letting the provider know they can reuse the PDF.
      const version = {
        ...row,
        available: storage === storageHere,
        started: !!executionId,
      };
      if (version.status === "processing" && executionId && version.available) {
        let state;
        try {
          state = await getRun(executionId).status;
        } catch {
          // A temporary SDK outage says nothing about the result.
          return version;
        }
        if (
          (state === "failed" || state === "cancelled") &&
          (await reports.markInterrupted(version.id, executionId))
        )
          version.status = "failed";
      }
      return version;
    }),
  );
  const id = event.url.searchParams.get("version") ?? versions[0]?.id;
  const selected = versions.find((v) => v.id === id);
  if (id && !selected) error(404);
  const tab = event.url.searchParams.get("tab");
  const overview = tab === "overview";
  const chat = tab === "chat";
  if (chat) event.depends("ai:history");
  const current = id && !overview && !chat ? await reports.find(id) : null;
  if (id && !overview && !chat && !current) error(404);

  // Only read private review files for authorized versions stored here.
  // A missing review must never hide the results saved in PostgreSQL.
  async function reviewWarnings(
    version: (typeof versions)[number],
    status: string,
    table: ReturnType<typeof reportTable>,
  ) {
    const fields = fieldWarnings(table);
    if (status !== "ready_with_issues") return { fields, pages: [] };
    if (version.available) {
      try {
        const path = join(
          reportDirectory(version.documentId, dev),
          version.id,
          "review.json",
        );
        const pages = pageWarnings(await read(path), table.reports);
        if (pages.length) return { fields, pages };
      } catch {
        // Older uploads and temporary storage failures can leave only the status.
      }
    }
    fields.push(
      "This PDF needs review, but the details are unavailable. Check the original PDF.",
    );
    return { fields, pages: [] };
  }
  const completed = overview ? await reports.overview() : [];
  const readings = await Promise.all(
    versions.flatMap((version) => {
      const saved = completed.find((run) => run.id === version.id);
      if (!saved) return [];
      const table = reportTable(saved.result);
      return [
        reviewWarnings(version, saved.status, table).then((warnings) => ({
          version,
          reports: table.reports,
          warnings,
          corrections: saved.corrections,
        })),
      ];
    }),
  );
  // A worker may finish between the history query and the result query.
  // Show the warning from the same snapshot as the values on screen.
  if (selected && current) selected.status = current.status;
  // An interrupted initial upload can leave a reservation without bytes.
  // Only failed runs need this check. A missing original requires a new upload.
  const original =
    current && selected?.available && current.status === "failed"
      ? await originalStatus(current.documentId)
      : undefined;
  const table = current?.result ? reportTable(current.result) : null;
  return {
    client: {
      id: client.id,
      name: client.displayName ?? "",
      context: clientContext.parse(client.context),
    },
    fixtures,
    readings,
    versions,
    original,
    selected: id,
    conversations: chat
      ? await aiConversations(db, user, client.id).list()
      : [],
    chatAdmin: event.locals.user?.admin === true,
    chatEnabled:
      !dev ||
      Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN),
    document:
      table && current && selected
        ? {
            reports: table.reports,
            warnings: await reviewWarnings(selected, current.status, table),
          }
        : null,
    corrections: current?.result ? await reports.history(current.id) : [],
  };
};

function configured() {
  if (dev && !process.env.AI_GATEWAY_API_KEY)
    return "The AI Gateway key is missing.";
  if (!dev && !process.env.BLOB_READ_WRITE_TOKEN)
    return "Private PDF storage is unavailable.";
}

export const actions: Actions = {
  upload: async (event) => {
    const { reports } = await open(event);
    const problem = configured();
    if (problem) return fail(503, { message: problem });
    // A fixture is a real upload. Resolve its bytes here, then follow the
    // same ownership, duplicate, storage and workflow path as a local file.
    const form = await event.request.formData();
    const file = form.get("pdf");
    const fixture = form.get("fixture");
    if (
      form.getAll("pdf").length > 1 ||
      form.getAll("fixture").length > 1 ||
      (file && fixture !== null)
    )
      return fail(400, { message: "Choose one file or one sample." });
    let filename: string;
    let bytes: Buffer;
    if (typeof fixture === "string") {
      const sample = fixturePdf(fixture);
      if (!sample) return fail(400, { message: "Choose a Labcorp sample." });
      ({ filename, bytes } = sample);
    } else {
      if (!(file instanceof File) || !file.size || file.size > maxPdfBytes)
        return fail(400, { message: "Choose a PDF up to 4 MB." });
      filename = file.name;
      bytes = Buffer.from(await file.arrayBuffer());
    }
    if (bytes.length > maxPdfBytes)
      return fail(400, { message: "Choose a PDF up to 4 MB." });
    const input = newDocument.safeParse({
      storage: dev ? "local" : "blob",
      filename,
      sha256: hash(bytes),
    });
    if (!input.success || bytes.subarray(0, 5).toString() !== "%PDF-")
      return fail(400, { message: "Choose a valid lab report PDF." });
    const reserved = await reports.upload(input.data);
    if (!reserved) error(404);
    if ((await launch(reserved, bytes)) === "upload-failed") {
      await reports.remove(reserved.document.id);
      await cleanup([reserved.document]);
      return fail(503, {
        message: "The PDF could not be saved. Please upload it again.",
      });
    }
    redirect(303, event.url.pathname + "?version=" + reserved.run.id);
  },
  reprocess: async (event) => {
    const { reports } = await open(event);
    const problem = configured();
    if (problem) return fail(503, { message: problem });
    const id = z
      .uuid()
      .safeParse((await event.request.formData()).get("documentId"));
    if (!id.success) error(404);
    const latest = (await reports.list()).find((v) => v.documentId === id.data);
    if (!latest || latest.storage !== (dev ? "local" : "blob"))
      return fail(409, {
        message: "Open this PDF in the workspace where it was uploaded.",
      });
    if (latest.status === "failed") {
      const original = await originalStatus(id.data);
      if (original === "unavailable")
        return fail(503, {
          message: "PDF storage is temporarily unavailable. Try again later.",
        });
      if (original === "missing")
        return fail(409, {
          message: "The original is missing. Upload the PDF again.",
        });
    }
    const reserved = await reports.reprocess(id.data);
    if (!reserved)
      return fail(409, {
        message: "This PDF is unavailable or already processing.",
      });
    await launch(reserved);
    redirect(303, event.url.pathname + "?version=" + reserved.run.id);
  },
  correct: async (event) => {
    const { reports } = await open(event);
    const change = correction.safeParse(
      Object.fromEntries(await event.request.formData()),
    );
    if (!change.success)
      return fail(400, { message: "Enter a corrected value and a reason." });
    if (!(await reports.correct(change.data))) error(404);
    redirect(303, event.url.pathname + "?version=" + change.data.extractionId);
  },
  edit: async (event) => {
    const { db, user, client, reports } = await open(event);
    const form = await event.request.formData();
    const values = form.getAll("value");
    const fields = form
      .getAll("label")
      .map((label, i) => ({ label, value: values[i] }))
      .filter((f) => f.label || f.value);
    const profile = clientProfile.safeParse({
      displayName: form.get("name"),
      context: {
        birthDate: form.get("birthDate"),
        sex: form.get("sex"),
        notes: form.get("notes"),
        fields,
      },
    });
    if (!profile.success)
      return fail(400, {
        message: "Check the date and label each additional client field.",
      });
    if (!(await saveClient(db, user, profile.data, client.id))) error(404);
    // Keep the reviewed version selected, unless another tab removed it.
    const destination = new URL(event.url.pathname, event.url);
    const tab = form.get("tab");
    if (tab === "details" || tab === "overview")
      destination.searchParams.set("tab", tab);
    const version = z.uuid().safeParse(form.get("version"));
    if (
      version.success &&
      (await reports.list()).some((row) => row.id === version.data)
    )
      destination.searchParams.set("version", version.data);
    redirect(303, destination.pathname + destination.search);
  },
  remove: async (event) => {
    const { reports } = await open(event);
    const form = await event.request.formData();
    const id = z.uuid().safeParse(form.get("documentId"));
    if (!id.success || form.get("confirm") !== "remove") error(404);
    const removed = await reports.remove(id.data);
    if (!removed) error(404);
    await cleanup([removed]);
    redirect(303, event.url.pathname);
  },
  deleteClient: async (event) => {
    const { db, user, client } = await open(event);
    const form = await event.request.formData();
    if (form.get("confirm") !== "DELETE")
      return fail(400, { message: "Type DELETE to confirm." });
    if (!(await deleteClient(db, user, client.id))) error(404);
    await cleanup({ providerId: user.id, clientId: client.id });
    redirect(303, "/clients");
  },
};
