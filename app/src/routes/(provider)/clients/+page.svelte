<script lang="ts">
  import type { PageProps } from "./$types";
  let { data }: PageProps = $props();
</script>

<svelte:head><title>Clients · Small Talk</title></svelte:head>
<h1>Clients</h1>
{#each data.clients as client (client.id)}
  <p>
    <a href="/clients/{client.id}/reports">
      {client.displayName ?? "Unnamed client"}
    </a>
  </p>
{:else}<p>No clients assigned.</p>{/each}
