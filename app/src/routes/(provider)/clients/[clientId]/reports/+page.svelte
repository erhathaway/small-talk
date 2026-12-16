<script lang="ts">
  import Report from "../../../../../lib/report/Report.svelte";
  import type { PageProps } from "./$types";
  let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.name} · Lab reports · Small Talk</title></svelte:head>

{#if data.sample}
  <Report name={data.name} />
{:else}
  <div class="empty">
    <h1>{data.name}</h1>
    <p>No reports yet.</p>
  </div>
{/if}

<style>
  .empty {
    padding: var(--pad);
  }
</style>
