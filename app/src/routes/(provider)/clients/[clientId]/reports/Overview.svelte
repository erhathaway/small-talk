<script lang="ts">
  // Keep each reading with its own report and date. Even two rows in the
  // same PDF can describe different specimens or unrelated sample cases.
  import ArrowUpRight from "@lucide/svelte/icons/arrow-up-right";
  import FileText from "@lucide/svelte/icons/file-text";
  import ReviewNotice from "./ReviewNotice.svelte";
  import FieldText from "../../../../../lib/extractions/FieldText.svelte";
  import SourceDrawer from "../../../../../lib/extractions/SourceDrawer.svelte";
  import { readingRange } from "../../../../../lib/report/reading-range";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  let flaggedOnly = $state(false);
  let groups = $derived(
    data.readings.map(({ version, reports, corrections, warnings }) => ({
      version,
      warnings,
      cards: reports.flatMap((report, i) =>
        report.collections.flatMap((collection) =>
          collection.panels.flatMap((panel) =>
            panel.observations.map((row) => ({
              row,
              report: i + 1,
              date: collection.collected,
              reviewDate: collection.reviewDate,
              panel: panel.name,
              correction: corrections.get(row.id),
              range: readingRange(row.value, row.referenceRange),
              source: version.available
                ? "/clients/" +
                  data.client.id +
                  "/reports/" +
                  version.id +
                  "/file"
                : undefined,
            })),
          ),
        ),
      ),
    })),
  );
  type Card = (typeof groups)[number]["cards"][number];
  let selected = $state.raw<Card>();
  let cards = $derived(groups.flatMap((g) => g.cards));
  // The filter is based on what the lab flagged. A visual comparison
  // against the printed interval must never invent a laboratory flag.
  let flagged = $derived(cards.filter((c) => c.row.flagReported).length);
  // History is newest first. Only surface a failure if the provider
  // hasn't already retried that PDF or received a newer result.
  let unfinished = $derived.by(() => {
    const seen = new Set<string>();
    return data.versions.filter((run) => {
      if (seen.has(run.documentId)) return false;
      seen.add(run.documentId);
      return run.status === "processing" || run.status === "failed";
    });
  });
</script>

{#if selected?.source}
  <SourceDrawer
    source={selected.source}
    name={selected.row.name}
    label={selected.row.citations.value.length ? "Result" : "Biomarker"}
    value={selected.row.citations.value.length
      ? selected.row.value
      : selected.row.name}
    citations={selected.row.citations.value.length
      ? selected.row.citations.value
      : selected.row.citations.name}
    dismiss={() => (selected = undefined)}
  />
{/if}

<div class="summary">
  <h2>Readings <span>{cards.length}</span></h2>
  {#if cards.length}
    <div class="filters" role="group" aria-label="Show readings">
      <button aria-pressed={!flaggedOnly} onclick={() => (flaggedOnly = false)}>
        All
      </button>
      <button aria-pressed={flaggedOnly} onclick={() => (flaggedOnly = true)}>
        Lab flags · {flagged}
      </button>
    </div>
  {/if}
</div>
{#each unfinished as run (run.id)}
  <p role="status">
    <a href={"?version=" + run.id}>
      {run.name} · {run.status === "failed"
        ? "Processing failed"
        : "Processing…"}
    </a>
  </p>
{/each}
{#if !groups.length && !unfinished.length}
  <p>No completed reports. <a href="?tab=history">View lab history</a></p>
{:else if groups.length && flaggedOnly && !flagged}
  <p>No lab flags were reported.</p>
{/if}
{#each groups as group (group.version.id)}
  {@const visible = group.cards.filter(
    (card) => !flaggedOnly || card.row.flagReported,
  )}
  {#if visible.length || !flaggedOnly}
    <section>
      <header>
        <a href={"?version=" + group.version.id}>
          <FileText />
          {group.version.name}
          <ArrowUpRight />
        </a>
        <span>
          v{group.version.version}{group.version.duplicate
            ? " · Duplicate PDF"
            : ""}
        </span>
      </header>
      <ReviewNotice
        warnings={group.warnings}
        source={group.version.available
          ? "/clients/" +
            data.client.id +
            "/reports/" +
            group.version.id +
            "/file"
          : undefined}
      />
      <div class="grid">
        {#each visible as card (card.row.id)}
          {@const row = card.row}
          {@const citation = row.citations.value[0] ?? row.citations.name[0]}
          <article>
            <div class="heading">
              <h3>
                <FieldText
                  label="Biomarker"
                  text={row.name}
                  source={card.source}
                  field="Biomarker"
                  review={row.review.name}
                />
              </h3>
              {#if row.flagReported}
                <span class="badge flag">Flag · {row.flag}</span>
              {:else if row.review.flag}
                <FieldText
                  label="Flag"
                  text={row.flag}
                  source={card.source}
                  field={row.name + " · Flag"}
                  review={row.review.flag}
                />
              {:else if card.range}
                <span
                  class={[
                    "badge",
                    { outside: card.range.comparison !== "In range" },
                  ]}
                >
                  {card.range.comparison}
                </span>
              {/if}
            </div>
            {#if card.panel !== "Reported results" || row.role !== "current"}
              <div class="panel">
                {card.panel}{row.role !== "current" ? " · " + row.role : ""}
              </div>
            {/if}
            <div class="measure">
              <strong class={{ unknown: !row.valueReported }}>
                <FieldText
                  label="Result"
                  text={row.value}
                  source={card.source}
                  field={row.name + " · Result"}
                  review={row.review.value}
                />
              </strong>{#if row.unit !== "—"}<span>
                  <FieldText
                    label="Unit"
                    text={row.unit === "missing" ? "Unit missing" : row.unit}
                    source={card.source}
                    field={row.name + " · Unit"}
                    review={row.review.unit}
                  />
                </span>{/if}
            </div>
            {#if card.correction}<p>
                Provider correction · <strong>{card.correction}</strong>
              </p>{/if}
            <div class="reference">
              {#if card.range}
                <div class="track" aria-hidden="true">
                  <i
                    style:left={card.range.point + "%"}
                    class={{ outside: card.range.comparison !== "In range" }}
                  ></i>
                </div>
              {/if}
              <div class="limits">
                <span>Reference range</span><strong>
                  <FieldText
                    text={row.referenceRange}
                    source={card.source}
                    field={row.name + " · Reference range"}
                    review={row.review.referenceRange}
                  />
                </strong>
              </div>
            </div>
            <footer>
              <span>
                Report {card.report} · Collection date: <FieldText
                  text={card.date}
                  source={card.source}
                  field="Collection date"
                  review={card.reviewDate}
                />
              </span>
              {#if citation && card.source}
                <button
                  onclick={() => (selected = card)}
                  aria-label={"Show PDF source for " +
                    row.name +
                    " on page " +
                    citation.page}
                >
                  <FileText /> p. {citation.page}
                </button>
              {:else if citation}<span>p. {citation.page}</span>{/if}
            </footer>
          </article>
        {:else}
          <p>No readings could be assigned. Check the original PDF.</p>
        {/each}
      </div>
    </section>
  {/if}
{/each}

<style>
  section,
  p {
    overflow-wrap: anywhere;
  }
  .summary,
  header,
  .heading,
  .measure,
  .limits,
  footer,
  .filters,
  a,
  footer button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .summary,
  .heading,
  .limits,
  footer {
    justify-content: space-between;
  }
  .summary {
    flex-wrap: wrap;
    margin-bottom: 1rem;
  }
  h2 {
    font-size: 1.22rem;
  }
  h2 span {
    font-weight: 450;
    color: var(--muted);
    font-size: 0.9rem;
    vertical-align: middle;
    margin-left: 0.25rem;
  }
  .filters {
    background: var(--canvas);
    padding: 0.2rem;
    border-radius: 0.6rem;
    gap: 0.12rem;
  }
  .filters button {
    padding: 0.42rem 0.8rem;
    border-radius: 0.43rem;
    font-size: 0.8rem;
    font-weight: 540;
    color: var(--muted);
  }
  [aria-pressed="true"] {
    background: white;
    color: var(--ink) !important;
  }
  section {
    margin-bottom: 1.65rem;
  }
  header {
    font-size: 0.83rem;
    margin-bottom: 0.78rem;
    color: var(--muted);
    flex-wrap: wrap;
  }
  header a {
    text-decoration: none;
    font-weight: 580;
    color: var(--ink);
    gap: 0.36rem;
  }
  header a:hover,
  footer button:hover {
    text-decoration: underline;
  }
  p {
    font-size: 0.8rem;
    line-height: 1.45;
    margin: 0 0 0.8rem;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
    gap: 0.85rem;
  }
  article {
    display: flex;
    flex-direction: column;
    min-width: 0;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 0.82rem;
    padding: 0.88rem 1rem 0;
  }
  .heading {
    align-items: baseline;
    flex-wrap: wrap;
  }
  h3 {
    font-size: 0.94rem;
    font-weight: 620;
    letter-spacing: -0.025em;
    line-height: 1.25;
  }
  .badge {
    flex: none;
    max-width: 48%;
    font-size: 0.69rem;
    font-weight: 560;
    border-radius: 0.48rem;
    padding: 0.22rem 0.48rem;
    background: #edf4ec;
    color: #35573a;
  }
  .badge.flag,
  .badge.outside {
    background: #ffebda;
    color: #923a19;
  }
  .panel {
    font-size: 0.72rem;
    margin-top: 0.25rem;
    color: var(--muted);
  }
  .measure {
    align-items: baseline;
    font-size: 0.84rem;
    color: var(--muted);
    margin: 0.35rem 0 0.65rem;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .measure strong {
    font-size: 1.7rem;
    letter-spacing: -0.045em;
    color: var(--ink);
    line-height: 1.2;
    font-weight: 600;
  }
  .measure .unknown {
    font-size: 1.1rem;
    color: var(--muted);
  }
  .reference {
    margin-top: auto;
  }
  .track {
    position: relative;
    height: 0.34rem;
    border-radius: 1rem;
    background: linear-gradient(
      to right,
      var(--canvas) 20%,
      var(--gold) 20% 80%,
      var(--canvas) 80%
    );
    margin: 0.3rem 0 0.64rem;
  }
  .track::before,
  .track::after {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    content: "";
    height: 0.6rem;
    width: 1px;
    background: #946f15;
    left: 20%;
  }
  .track::after {
    left: 80%;
  }
  i {
    position: absolute;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 0.79rem;
    height: 0.79rem;
    border: 2px solid white;
    background: var(--ink);
    border-radius: 50%;
    z-index: 1;
  }
  i.outside {
    background: #b54219;
  }
  .limits,
  footer {
    font-size: 0.75rem;
    color: var(--muted);
    flex-wrap: wrap;
  }
  .limits strong {
    font-weight: 550;
    color: var(--ink);
  }
  footer {
    border-top: 1px solid var(--canvas);
    margin-top: 0.66rem;
    min-height: 2.4rem;
  }
  footer button {
    font-size: inherit;
    gap: 0.23rem;
    color: var(--ink);
    padding: 0.44rem 0;
  }
  @media (max-width: 450px) {
    .filters button {
      padding-inline: 0.52rem;
    }
  }
</style>
