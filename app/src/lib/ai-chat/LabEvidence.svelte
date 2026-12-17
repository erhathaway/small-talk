<script lang="ts">
  // Each source button uses the version saved with this message, even
  // when a newer extraction has since replaced it in the overview.
  import SourceDrawer from "../extractions/SourceDrawer.svelte";
  import { aiEvidence } from "../../../../types/ai-labs";
  import type { AiReading } from "../../../../types/ai-labs";
  import type { ReportedField } from "../../../../types/lab-report";
  let { clientId, data }: { clientId: string; data: unknown } = $props();
  const evidence = $derived(aiEvidence.parse(data));
  const number = new Intl.NumberFormat("en-US", {
    maximumSignificantDigits: 6,
  });
  function display(field: ReportedField) {
    return field.status === "reported"
      ? field.value
      : field.status.replaceAll("_", " ");
  }
  function locate(row: AiReading, label: string, field: ReportedField) {
    const citations =
      field.status === "reported"
        ? row.sources
            .filter(
              (s) =>
                field.sourceIds.includes(s.id) &&
                s.verification !== "unverified",
            )
            .map((s) => ({
              page: s.page,
              bounds: s.bounds,
              fragment: s.fragments?.[0]?.index,
            }))
        : [];
    return {
      source: "/clients/" + clientId + "/reports/" + row.extractionId + "/file",
      name: display(row.name),
      label,
      value: display(field),
      citations,
    };
  }
  let selected = $state<ReturnType<typeof locate>>();
</script>

{#snippet field(row: AiReading, label: string, item: ReportedField)}
  {@const ref = locate(row, label, item)}
  {#if ref.citations.length}
    <button
      title={"Open " + label + " in PDF"}
      onclick={() => (selected = ref)}
    >
      {ref.value} <small>p. {ref.citations[0].page}</small>
    </button>
  {:else}<span>
      {item.status === "reported" ? "unverified" : ref.value}
    </span>{/if}
{/snippet}

<section aria-label="Lab evidence">
  <h3>Reported results</h3>
  {#each evidence.inspections ?? [] as review, i (i)}
    <small>
      Image inspected · {review.approximate ? "approximate " : ""}{review.view} ·
      p. {review.page}
    </small>
  {/each}
  {#each evidence.readings as row (row.extractionId + row.observationId)}
    <div class="reading">
      <header>
        {@render field(row, "Biomarker", row.name)}
        <small>{row.reportId} · {row.role}</small>
      </header>
      <dl>
        <dt>Collected</dt>
        <dd>{@render field(row, "Collected", row.collected)}</dd>
        <dt>Result</dt>
        <dd>
          {@render field(row, "Result", row.value)}
          {@render field(row, "Unit", row.unit)}
        </dd>
        <dt>Reference</dt>
        <dd>{@render field(row, "Reference interval", row.referenceRange)}</dd>
        {#if row.flag.status !== "missing" && row.flag.status !== "not_applicable"}<dt>
            Lab flag
          </dt>
          <dd>{@render field(row, "Flag", row.flag)}</dd>{/if}
        {#if row.correction}<dt>Provider correction</dt>
          <dd>
            {row.correction} ·
            <a
              href={"/clients/" +
                clientId +
                "/reports?version=" +
                row.extractionId}
              target="_blank"
              rel="noreferrer"
            >
              View history
            </a>
          </dd>{/if}
      </dl>
    </div>
  {/each}
  {#if evidence.changes.length}
    <h3>Comparison of reported results</h3>
    {#each evidence.changes as change (change.name)}
      <p>
        {change.name} · {#if change.comparable && change.absoluteChange !== undefined}Calculated
          change {number.format(change.absoluteChange)}
          {change.unit}{#if change.percentageChange !== undefined}
            ({number.format(change.percentageChange)}%){/if}{change.normalized
            ? " · converted to baseline units"
            : ""}{:else}{change.reason}{/if}
      </p>
    {/each}
  {/if}
</section>
{#if selected}<SourceDrawer
    {...selected}
    dismiss={() => (selected = undefined)}
  />{/if}

<style>
  section {
    margin-top: 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    padding: 1rem;
    display: grid;
    gap: 0.75rem;
    overflow-wrap: anywhere;
  }
  h3 {
    font-size: 0.9rem;
    margin: 0;
  }
  header {
    display: flex;
    justify-content: space-between;
    gap: 0.8rem;
    flex-wrap: wrap;
    font-weight: 600;
  }
  .reading {
    border-top: 1px solid var(--line);
    padding-top: 0.6rem;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.3rem 1rem;
    margin: 0.5rem 0 0;
    font-size: 0.9rem;
  }
  dt,
  small,
  span {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
  button {
    border: 0;
    padding: 0;
    color: inherit;
    background: none;
    font: inherit;
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 0.22em;
    text-decoration-color: var(--edge);
  }
  button:hover,
  button:focus-visible {
    text-decoration-color: currentColor;
  }
</style>
