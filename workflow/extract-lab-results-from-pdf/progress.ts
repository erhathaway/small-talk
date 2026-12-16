/**
 * The CLI needs only the saved files. Admin and provider runs also send small updates
 * through the SDK's durable stream. Release the writer after each message
 * so another step can report progress on the same run.
 */
import { getWritable } from "workflow";
import type { PdfJob } from "../../types/pdf-workflow";
import { progress, type Progress } from "../../types/extraction-run";

export async function publish(job: PdfJob, event: Progress) {
  if (!job.streamProgress) return;
  const message = progress.parse(event);
  // A broken progress channel must never retry paid work or turn a saved
  // result into a failure. The page also refreshes from durable storage.
  try {
    const writer = getWritable<Progress>().getWriter();
    try {
      await writer.write(message);
    } finally {
      writer.releaseLock();
    }
  } catch {
    console.warn("Could not stream extraction progress");
  }
}

export async function finishProgress() {
  "use step";
  try {
    await getWritable().close();
  } catch {
    console.warn("Could not close extraction progress stream");
  }
}
