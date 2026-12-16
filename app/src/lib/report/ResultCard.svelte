<script lang="ts">
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import ArrowDown from "@lucide/svelte/icons/arrow-down";
  import { rangeStatus, type Observation } from "./sample";
  import Range from "./Range.svelte";
  let {
    row,
    selected,
    choose,
  }: {
    row: Observation;
    selected: boolean;
    choose: (row: Observation) => void;
  } = $props();
</script>

<button
  class="card surface"
  aria-pressed={selected}
  onclick={() => choose(row)}
  aria-label={`${row.name}, ${row.value} ${row.unit}, ${rangeStatus(row)}, reference ${row.low} to ${row.high}`}
>
  <span>
    <b>{row.name}</b><span class="measure">
      <strong>
        {row.value}
      </strong>{#if rangeStatus(row) === "Above range"}<ArrowUp
        />{:else if rangeStatus(row) === "Below range"}<ArrowDown
        />{/if}{row.unit}
    </span>
  </span>
  <Range result={row} />
</button>

<style>
  .measure {
    display: flex;
    align-items: baseline;
    gap: 0.32rem;
    white-space: nowrap;
    line-height: 1.16;
  }
  strong {
    font-size: 1.7rem;
    letter-spacing: -0.035em;
  }
  .card {
    align-items: center;
    grid-template-columns: 58% 37%;
    min-height: 5.25rem;
  }
  .card[aria-pressed="true"] {
    background: var(--selected);
  }
  .card .measure {
    margin-top: 0.18rem;
  }
  .measure :global(svg) {
    width: 1.13rem;
    height: 1.4rem;
    align-self: center;
    margin-inline: -0.25rem -0.2rem;
  }
  @media (max-width: 1150px) {
    .card {
      padding-inline: 0.72rem;
      grid-template-columns: 59% 35%;
    }
  }
</style>
