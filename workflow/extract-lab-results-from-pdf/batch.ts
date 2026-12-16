/**
 * Run a set of already-authorized PDFs. Each child owns its own stream,
 * results and retries. The parent waits between groups so leaving the
 * admin page neither cancels queued PDFs nor starts them all at once.
 */
import { start } from "workflow/api";
import { extractLabResultsFromPdf } from "./workflow";
import type { PdfJob } from "../../types/pdf-workflow";

export async function extractBatch(jobs: PdfJob[], concurrency: number) {
  "use workflow";
  for (let first = 0; first < jobs.length; first += concurrency) {
    // A damaged report should not keep us from running the other samples.
    await Promise.allSettled(
      jobs.slice(first, first + concurrency).map(async (job) => {
        const run = await start(extractLabResultsFromPdf, [job]);
        return await run.returnValue;
      }),
    );
  }
}
