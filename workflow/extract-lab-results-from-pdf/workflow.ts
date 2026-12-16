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
 * workflow for the whole file. We work on pages 1 and 2 together, then 3 and
 * 4, then 5 and 6. Each page can finish its own checks while the other page
 * in the pair is still being read.
 *
 * Those pairs only control how much work we start at once. A report can begin
 * on page 2 and continue through page 5. Once all six pages are ready,
 * assembleDocument in steps.ts puts them back in order and asks reconcile.ts
 * to find the report boundaries.
 */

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
  // Think of the file as a stack of loose pages. First make a list of what is
  // on each page. We can then read pages in parallel without assuming that
  // they all belong to the same person.
  const count = await indexPdf(job);
  // Read two pages at a time. With three readings per page, that keeps us to
  // six simultaneous requests even for a long PDF.
  const reviews: number[] = [];
  for (let first = 1; first <= count; first += 2) {
    const pages = first < count ? [first, first + 1] : [first];
    // The outer Promise.all waits for both pages before starting the next
    // pair. Within a pair, page 1 can go on to image review while page 2 is
    // still waiting for its first answers.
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
}
