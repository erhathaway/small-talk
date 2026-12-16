<script lang="ts">
  import type { PageData } from "./$types";
  let {
    document,
    source,
  }: { document: NonNullable<PageData["document"]>; source: string } = $props();
</script>

{#each document.reports as report, i (report.id)}
  <section>
    <h3>Report {i + 1} {report.laboratory ? " · " + report.laboratory : ""}</h3>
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
                    {row.name}{#if row.role !== "current"}<small>
                        {row.role}
                      </small>{/if}
                  </th>
                  <td><strong>{row.value}</strong></td>
                  <td class={{ uncertain: row.unit === "unverified" }}>
                    {row.unit}
                  </td>
                  <td>{row.referenceRange}</td>
                  <td>{row.flag}</td>
                  <td>
                    {#if row.page}<a
                        href={source + "#page=" + row.page}
                        target="_blank"
                        rel="noreferrer"
                      >
                        p. {row.page}
                      </a>{:else}—{/if}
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
  section + section {
    margin-top: 1.8rem;
    padding-top: 1.4rem;
    border-top: 1px solid var(--line);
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
