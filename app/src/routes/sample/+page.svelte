<script lang="ts">
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>{data.client} · Lab reports · Small Talk</title>
</svelte:head>

<p class="client">Sample · {data.client}</p>
<h1>Lab reports</h1>

<ul>
  {#each data.reports as report (report.id)}
    <li>
      <h2>{report.title}</h2>
      <span>{report.lab} · Test {report.id}</span>
    </li>
  {/each}
</ul>

<style>
  .client {
    margin: 0 0 0.25rem;
    color: var(--muted);
  }

  ul {
    margin: 2rem 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    padding-block: 1.25rem;
    border-block: 1px solid var(--line);
  }

  h2 {
    margin: 0;
    font-size: 1.125rem;
    font-weight: 550;
    text-transform: capitalize;
  }

  span {
    font-size: 0.875rem;
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
</style>
