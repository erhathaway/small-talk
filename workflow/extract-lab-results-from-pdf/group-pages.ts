/**
 * Decide where one report ends and the next begins. A specimen ID identifies
 * the sample the lab tested. A person can give more than one sample on the
 * same day, so even a matching name and date would leave room for a mistake.
 *
 * When we cannot tell which sample a page belongs to, we keep it for review.
 * Its results stay out of the person’s report.
 *
 * The first question is whether the identifying details are actually printed
 * beside the right labels. A date beside “Reported” tells us when the lab
 * issued the report. A date beside “Collected” tells us when the sample was
 * taken. Both dates can appear several times on one page.
 *
 * Then we compare each page with the group immediately before it. In sample
 * 322000, page 5 repeats the sample number under “Accession”, another label
 * the lab uses to track a sample. Page 6 lacks that link. Page order alone
 * cannot carry the identity from page 5 to page 6.
 */

import type { LabReportConsensus } from "../../types/extraction";
import type { Item } from "./evidence";
import type { inspectPage } from "./page";

export type Page = Pick<
  Awaited<ReturnType<typeof inspectPage>>,
  "fragments" | "geometry" | "canvas"
> &
  LabReportConsensus;

const labels = {
  specimen: /^specimen (id|number):?$/i,
  dob: /^(dob|date of birth):?$/i,
  collected: /^date (and time )?collected:?$/i,
  reported: /^date (and time )?reported:?$/i,
};
const identifier = (s: string) => s.replaceAll("−", "-");
const x = (i: Item) => i.transform[4];
const y = (i: Item) => i.transform[5];

// A date can repeat as received, collected and reported. Only accept it
// next to the corresponding label, or directly below a column heading.
export function headerField(page: Page, key: keyof typeof labels) {
  const value = page.output[key];
  if (!value) return;
  const anchors = page.fragments.filter((i) => labels[key].test(i.text));
  // We can associate this page with only one sample. If we find conflicting
  // sample numbers, hold the page for review rather than assigning all
  // results to one sample.
  if (key === "specimen" && anchors.length > 1) {
    const ids = anchors.map(
      (anchor) =>
        page.fragments
          .filter((i) => Math.abs(y(anchor) - y(i)) < 2 && x(i) > x(anchor))
          .sort((a, b) => x(a) - x(b))[0],
    );
    if (ids.some((i) => !i || identifier(i.text) !== identifier(value))) return;
  }
  for (const anchor of anchors) {
    const matches = page.fragments.filter((i) => {
      const right = x(i) - x(anchor) - anchor.width;
      const below = y(anchor) - y(i);
      // A value beside its heading can sit just above or below it. Allow less
      // than 2 PDF units of drift and a gap under 36. The -1 allows the
      // measured edges of the two text boxes to overlap slightly.
      const aligned = Math.abs(below) < 2 && right >= -1 && right < 36;
      // A value under a heading is usually about one line down. Try a drop of
      // more than 4 and less than 19 units, with centers less than 36 units
      // apart. These estimates help avoid reading a date from the next
      // column.
      const stacked =
        below > 4 &&
        below < 19 &&
        Math.abs(x(i) + i.width / 2 - x(anchor) - anchor.width / 2) < 36;
      if (!aligned && !stacked) return false;
      return key === "specimen"
        ? identifier(i.text) === identifier(value)
        : i.text === value || i.text.startsWith(value + " ");
    });
    if (matches.length === 1)
      return { item: matches[0], text: matches[0].text.slice(0, value.length) };
  }
}

type Group = {
  pages: Page[];
  specimen: string | null;
  dob: string | null;
  collected: string | null;
  reported: string | null;
  reason?: string;
};

// If we cannot place page 2, we also stop carrying information from page 1
// forward. Page 3 needs enough information to stand on its own.
export function groupPages(pages: Page[]) {
  const groups: Group[] = [];
  for (const p of pages) {
    const specimen = headerField(p, "specimen")?.text;
    const dob = headerField(p, "dob")?.text ?? null;
    const collected = headerField(p, "collected")?.text ?? null;
    const reported = headerField(p, "reported")?.text ?? null;
    const previous = groups.at(-1);
    const accession = p.fragments.filter((i) =>
      /^Accessions?:\s*\d+$/i.test(i.text),
    );
    const number =
      accession.length === 1 ? accession[0].text.split(":")[1].trim() : null;
    // A lab may repeat the sample number under “Accession” without the
    // dashes. Check the number and date of birth together. A shared date
    // alone could link results from different samples.
    const linked =
      !p.output.specimen &&
      !p.fragments.some((i) => labels.specimen.test(i.text)) &&
      number &&
      previous?.specimen?.replaceAll("-", "") === number &&
      dob &&
      previous.dob === dob;
    const key = specimen
      ? identifier(specimen)
      : linked
        ? previous.specimen
        : null;
    // If readers disagree about which sample this is and no answer wins, even
    // perfectly copied numbers could go into the wrong report.
    const conflict = p.votes.some(
      (v) => v.row === "page" && !v.supporters.length,
    );
    const uncertain =
      conflict ||
      !key ||
      !dob ||
      (!!p.output.collected && !collected) ||
      (!!p.output.reported && !reported) ||
      accession.length > 1;
    if (
      !uncertain &&
      previous &&
      !previous.reason &&
      previous.specimen === key &&
      previous.dob === dob &&
      (!previous.reported || !reported || previous.reported === reported) &&
      (!previous.collected || !collected || previous.collected === collected)
    ) {
      previous.pages.push(p);
      // Sometimes the first page leaves the date blank. Keep the first date
      // we can confirm so later pages have something to check against.
      previous.reported ??= reported;
      previous.collected ??= collected;
    } else {
      groups.push({
        pages: [p],
        specimen: key,
        dob,
        collected,
        reported,
        ...(uncertain ? { reason: "Unconfirmed specimen or identity" } : {}),
      });
    }
  }
  return groups;
}
