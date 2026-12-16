<script lang="ts">
  import { page } from "$app/state";
  import { resolve } from "$app/paths";
</script>

<svelte:head>
  <title>{page.status} · Small Talk</title>
</svelte:head>

<h1>{page.status === 404 ? "Page not found" : "Couldn’t load this page"}</h1>
<p><a href={resolve("/")}>Return to lab reports</a></p>
