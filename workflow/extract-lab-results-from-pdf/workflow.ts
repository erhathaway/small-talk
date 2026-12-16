/**
 * Start here to see how a PDF becomes a set of lab reports. We read each
 * page, ask for a second look at hard-to-read details, then decide which
 * pages belong together. One PDF can contain results for several people.
 *
 * Vercel’s Workflow SDK keeps a history of work done for one PDF. The
 * “use workflow” line tells the build tool that this function decides what
 * happens next. Functions marked “use step” in steps.ts do the work.
 *
 * Imagine page 1 finishes while page 2 is still being read. The SDK can
 * walk through this function again using the recorded result for page 1.
 * This is why the same inputs must lead to the same sequence of steps.
 * Reading a file or asking the AI here could give a different answer each
 * time, so those operations belong inside steps.
 *
 * This automatic replay happens within one run. The command-line option
 * --replay starts a new run using answers saved by an earlier one.
 *
 * To follow one example, imagine a six-page PDF. The local runner starts one
 * workflow for the whole file. By default pages 1 through 4 start together. Once their
 * readings and any image checks finish, pages 5 and 6 start together. Each
 * reader still sees just one page per request.
 *
 * These groups only control how much work we start at once. A report can begin
 * on page 2 and continue through page 5. Once all six pages are ready,
 * assembleDocument in steps.ts puts them back in order and asks reconcile.ts
 * to find the report boundaries.
 */

import { finishProgress } from "./progress";
import type { PdfJob } from "../../types/pdf-workflow";
import {
  indexPdf,
  extractSlot,
  verifyPage,
  reviewImage,
  assembleDocument,
} from "./steps";

export async function extractLabResultsFromPdf(job: PdfJob) {
  "use workflow";
  try {
    // Think of the file as a stack of loose pages. First make a list of what is
    // on each page. We can then read pages in parallel without assuming that
    // they all belong to the same person.
    const count = await indexPdf(job);
    // Use the limit saved with this job so SDK replay schedules the same
    // groups even if the runner's defaults change. With four pages and three
    // readers, a single PDF can start up to twelve calls.
    const pagesAtOnce = job.pageConcurrency;
    const reviews: number[] = [];
    for (let first = 1; first <= count; first += pagesAtOnce) {
      // A short final group stops at the last physical page. Promise.all
      // returns answers in page order even if a later page finishes first.
      const pages = Array.from(
        { length: Math.min(pagesAtOnce, count - first + 1) },
        (_, offset) => first + offset,
      );
      const selected = await Promise.all(
        pages.map(async (page) => {
          // A slot is one numbered place for an independent answer on this
          // page. With three slots, start all three readings together and wait
          // for all of them. A retry fills the same place and never gets an
          // extra vote.
          await Promise.all(
            job.models.map((_, i) => extractSlot(job, page, i + 1)),
          );
          // Only pages with a specific question about a chart unit or symbol
          // get an extra image reading. We can still have unanswered questions
          // on other pages.
          if (await verifyPage(job, page)) {
            await reviewImage(job, page);
            return page;
          }
        }),
      );
      // A page number here means we asked for a closer look. It does not mean
      // the image settled the question. The outcome is in the page’s review
      // file.
      for (const page of selected) if (page) reviews.push(page);
    }
    // A page may finish before the page that explains its headings. Wait for
    // the whole stack before deciding which answers go together.
    return await assembleDocument(job, count, reviews);
  } finally {
    if (job.streamProgress) await finishProgress();
  }
}
