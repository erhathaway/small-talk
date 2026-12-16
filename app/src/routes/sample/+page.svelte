<script lang="ts">
  import Report from "../../lib/report/Report.svelte";
  import type { PageProps } from "./$types";
  let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.name} · Lab reports · Small Talk</title></svelte:head>

<Report name={data.name} />
