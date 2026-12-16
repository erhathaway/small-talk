<script lang="ts">
  import UsagePills from "./UsagePills.svelte";
  import type { Usage } from "../../../../../../../types/extraction-run";
  import SourceDrawer from "./SourceDrawer.svelte";
  import type { PageData } from "./$types";
  let {
    document,
    source,
    usage,
  }: {
    document: NonNullable<PageData["document"]>;
    source: string;
    usage?: Record<string, Usage>;
  } = $props();
  type Row =
    (typeof document.reports)[number]["collections"][number]["panels"][number]["observations"][number];
  type Field = keyof Row["citations"];
  const labels = {
    name: "Biomarker",
    value: "Result",
    unit: "Unit",
    referenceRange: "Range",
    flag: "Flag",
  };
  let selected = $state.raw<{ row: Row; field: Field }>();
</script>

{#snippet cell(row: Row, field: Field, pageLink = false)}
  {@const citation = row.citations[field][0]}
  {#if citation}
    <button
      title="View in source PDF"
      aria-label={pageLink
        ? `View ${row.name} on page ${citation.page}`
        : `Show source for ${row.name} ${labels[field].toLowerCase()} ${row[field]}`}
      onclick={() => (selected = { row, field })}
    >
      {pageLink ? "p. " + citation.page : row[field]}
    </button>
  {:else}
    {pageLink ? "—" : row[field]}
  {/if}
{/snippet}

{#if selected}
  <SourceDrawer
    {source}
    name={selected.row.name}
    label={labels[selected.field]}
    value={selected.row[selected.field]}
    citations={selected.row.citations[selected.field]}
    dismiss={() => (selected = undefined)}
  />
{/if}

{#each document.reports as report, i (report.id)}
  <section>
    <div class="report-heading">
      <h3>
        Report {i + 1}
        {report.laboratory ? " · " + report.laboratory : ""}
      </h3>
      <UsagePills usage={usage?.[report.id]} scope="Report" />
    </div>
    {#each report.collections as collection (collection.id)}
      <div class="date">Collected {collection.collected}</div>
      {#each collection.panels as panel (panel.id)}
        <div class="table-wrap">
          <table>
            <caption>{panel.name}</caption>
            <thead>
              <tr>
                <th>Biomarker</th><th>Result</th><th>Unit</th><th>Range</th><th>
                  Flag
                </th><th>Page</th>
              </tr>
            </thead>
            <tbody>
              {#each panel.observations as row (row.id)}
                <tr>
                  <th>
                    {@render cell(
                      row,
                      "name",
                    )}{#if row.role !== "current"}<small>
                        {row.role}
                      </small>{/if}
                  </th>
                  <td><strong>{@render cell(row, "value")}</strong></td>
                  <td class={{ uncertain: row.unit === "unverified" }}>
                    {@render cell(row, "unit")}
                  </td>
                  <td>{@render cell(row, "referenceRange")}</td>
                  <td>{@render cell(row, "flag")}</td>
                  <td>
                    {@render cell(
                      row,
                      row.citations.value.length ? "value" : "name",
                      true,
                    )}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/each}
    {/each}
  </section>
{:else}
  <p>No reports could be assigned. Check Issues and the original PDF.</p>
{/each}

<style>
  button {
    text-align: inherit;
    text-decoration: underline dotted var(--edge);
    text-underline-offset: 0.22em;
  }
  button:hover,
  button:focus-visible {
    background: var(--lemon);
    text-decoration: underline;
  }

  section + section {
    margin-top: 1.8rem;
    padding-top: 1.4rem;
    border-top: 1px solid var(--line);
  }
  .report-heading {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  h3 {
    font-size: 1.13rem;
  }
  .date,
  small {
    color: var(--muted);
    font-size: 0.78rem;
    display: block;
    margin-top: 0.25rem;
  }
  .table-wrap {
    overflow: auto;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    font-size: 0.84rem;
    text-align: left;
    font-variant-numeric: tabular-nums;
  }
  caption {
    text-align: left;
    font-weight: 600;
    padding: 1rem 0 0.5rem;
  }
  th,
  td {
    padding: 0.62rem 0.46rem;
    border-bottom: 1px solid var(--line);
    vertical-align: top;
  }
  th {
    font-weight: 500;
  }
  thead {
    background: var(--paper);
    font-size: 0.75rem;
    color: var(--muted);
  }
  td:not(:nth-child(4)) {
    white-space: nowrap;
  }
  .uncertain {
    color: #874d0c;
    background: var(--selected);
  }
</style>
