<script lang="ts">
  import type { Usage } from "../../../../../../../types/extraction-run";
  let {
    usage,
    scope = "Run",
    compact = false,
  }: { usage?: Usage; scope?: "Run" | "Report"; compact?: boolean } = $props();
  const description = $derived(
    scope === "Run"
      ? "All PDF pages, including unassigned pages"
      : "Only pages assigned to this report",
  );
</script>

<div
  class={["usage", { compact }]}
  role="group"
  aria-label={scope + " usage in tokens and USD"}
  title={description + " · successful readings and image reviews"}
>
  <span>
    {usage?.tokens == null
      ? "Tokens unavailable"
      : usage.tokens.toLocaleString("en-US") + " tokens"}
  </span>
  <span>
    {usage?.cost == null ? "Cost unavailable" : "$" + usage.cost.toFixed(5)}
  </span>
</div>

<style>
  .usage {
    display: flex;
    align-items: center;
    gap: 0.32rem;
    flex-wrap: wrap;
    font-size: 0.76rem;
    font-variant-numeric: tabular-nums;
    font-weight: 500;
  }
  .compact {
    font-size: 0.69rem;
    gap: 0.24rem;
  }
  span {
    padding: 0.18em 0.62em;
    line-height: 1.4;
    border-radius: 99px;
    background: var(--paper);
    border: 1px solid var(--line);
    white-space: nowrap;
  }
  span + span {
    background: #edf5eb;
    border-color: #cfe0cc;
    color: #2d593f;
  }
</style>
