// The model supplies only observation filters and scoped references.
// Report facts and comparison arithmetic come from the domain.
import { tool } from "ai";
import type { z } from "zod";
import { workerDatabase } from "../../../db/connection";
import { aiReadLabs, aiSourceEvidence } from "../../../domain/ai-labs";
import {
  aiReportRef,
  aiObservationFilter,
  aiComparison,
  aiReportPair,
  aiInspection,
  aiSourceRequest,
  type AiObservationFilter,
  type AiInspection,
} from "../../../types/ai-labs";
import { aiInspectPage } from "./inspect";
import { aiRepeatableTool } from "./execution";

async function lookup(
  thread: string,
  filter: AiObservationFilter,
  compare: boolean,
  pair?: z.infer<typeof aiReportPair>,
  includeReport = false,
) {
  "use step";
  return aiReadLabs(
    workerDatabase(),
    thread,
    filter,
    compare,
    pair,
    includeReport,
  );
}
async function sources(thread: string, input: z.infer<typeof aiSourceRequest>) {
  "use step";
  const result = await aiSourceEvidence(workerDatabase(), thread, input);
  return result ? { sources: result.sources } : { unavailable: true };
}

export function aiLabTools(thread: string) {
  const inspect = aiRepeatableTool(async (input: AiInspection) =>
    aiInspectPage(thread, input),
  );
  const read = (filter: AiObservationFilter) => lookup(thread, filter, false);
  return {
    aiGetLabReport: tool({
      description:
        "Read all extracted observations in a report. Specify the report ID if several share the PDF.",
      inputSchema: aiReportRef,
      execute: aiRepeatableTool(
        async (ref: z.infer<typeof aiReportRef>) =>
          lookup(thread, ref, false, undefined, true),
        true,
      ),
    }),
    aiGetObservations: tool({
      description:
        "Fetch verified readings by printed name substring, date or ID. Omit optional filters to search every latest completed report. Include collection dates, ranges, corrections and source IDs.",
      inputSchema: aiObservationFilter,
      execute: aiRepeatableTool(read, true),
    }),
    aiCompareObservations: tool({
      description:
        "Compare biomarkers by collection date across the client history. Use a printed name or substring. Omit extractionId to compare across uploads.",
      inputSchema: aiComparison,
      execute: aiRepeatableTool(
        async (filter: AiObservationFilter) => lookup(thread, filter, true),
        true,
      ),
    }),
    aiCompareReports: tool({
      description:
        "Compare two report references and find added, missing or changed readings.",
      inputSchema: aiReportPair,
      execute: aiRepeatableTool(
        async (pair: z.infer<typeof aiReportPair>) =>
          lookup(thread, {}, true, pair),
        true,
      ),
    }),
    aiGetSourceEvidence: tool({
      description:
        "Read exact PDF text and available geometry for source IDs from one report.",
      inputSchema: aiSourceRequest,
      execute: aiRepeatableTool(
        async (input: z.infer<typeof aiSourceRequest>) =>
          sources(thread, input),
      ),
    }),
    aiInspectPdf: tool<
      AiInspection,
      Awaited<ReturnType<typeof inspect>>,
      Record<string, unknown>
    >({
      description:
        "Visually review a disputed field using a cited PDF image. First retrieve the observation. Use only sources on the requested page.",
      inputSchema: aiInspection,
      execute: inspect,
      toModelOutput({ output }) {
        if (!("image" in output) || !output.image)
          return { type: "text", value: JSON.stringify(output) };
        return {
          type: "content",
          value: [
            {
              type: "text",
              text: JSON.stringify({
                page: output.page,
                view: output.view,
                approximate: output.approximate,
              }),
            },
            {
              type: "file",
              mediaType: "image/png",
              data: { type: "data", data: output.image },
            },
          ],
        };
      },
    }),
  };
}
