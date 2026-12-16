<script lang="ts">
  import type { PageProps } from "./$types";
  let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.name} · Small Talk</title></svelte:head>
<p>{data.name}</p>
<h1>Lab reports</h1>
{#if data.sample}<p>
    <a href="/sample">Sample · Comprehensive metabolic panel</a>
  </p>
{:else}<p>No reports yet.</p>{/if}
