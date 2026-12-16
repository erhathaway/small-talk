/**
 * The CLI needs only the saved files. Admin runs also send small updates
 * through the SDK's durable stream. Release the writer after each message
 * so another step can report progress on the same run.
 */
import { getWritable } from "workflow";
import type { PdfJob } from "../../types/pdf-workflow";
import { progress, type Progress } from "../../types/extraction-run";

export async function publish(job: PdfJob, event: Progress) {
  if (!job.streamProgress) return;
  const writer = getWritable<Progress>().getWriter();
  try {
    await writer.write(progress.parse(event));
  } finally {
    writer.releaseLock();
  }
}

export async function finishProgress() {
  "use step";
  await getWritable().close();
}
