import type { ProviderProgress } from "../../../../types/extraction-run";

// Pages run in parallel. Page 4 finishing first doesn't mean four pages are
// done. Count each independent reading once, even after retries or replay.
export function trackReport() {
  const readings = new Set<string>();
  const checked = new Set<number>();
  const images = new Set<number>();
  const retries = new Set<string>();
  let pages = 0;
  let active = false;
  const reviewed = new Set<number>();
  let saving = false;

  return ({ stage, page, slot, pages: total }: ProviderProgress) => {
    if (total) pages = total;
    if (page) {
      active = true;
      const key = page + "/" + (slot ?? "image");
      const complete = slot ? readings.has(key) : reviewed.has(page);
      if (stage === "retrying" && !complete) retries.add(key);
      else if (stage !== "checked") retries.delete(key);
      if (stage === "read") readings.add(key);
      // A check can only start once all three answers are saved. Recover
      // any missing reading events from that stronger evidence.
      if (
        stage === "checked" ||
        stage === "reviewing" ||
        stage === "reviewed"
      ) {
        checked.add(page);
        for (const reader of [1, 2, 3]) {
          readings.add(page + "/" + reader);
          retries.delete(page + "/" + reader);
        }
      }
      if (stage === "reviewing" && !complete) images.add(page);
      if (stage === "reviewed") {
        images.delete(page);
        reviewed.add(page);
      }
    }
    if (stage === "assembling" || stage === "saved") saving = true;

    // Every provider upload has three independent readers. The optional
    // image checks have no known total, so don't estimate a completion time.
    // A page can reach verification while other pages are still being
    // read. Keep Read active until the last independent reading arrives.
    const expected = pages * 3;
    const step = saving
      ? 3
      : !pages && !active
        ? 0
        : !pages || readings.size < expected
          ? 1
          : 2;
    return {
      step,
      pages,
      readings: readings.size,
      expected,
      checked: checked.size,
      reviewing: images.size,
      retrying: !saving && retries.size > 0,
    };
  };
}
