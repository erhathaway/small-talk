<script lang="ts">
  import Expand from "@lucide/svelte/icons/expand";
  import X from "@lucide/svelte/icons/x";
  import { results, rangeStatus, type Observation } from "./sample";
  import Range from "./Range.svelte";
  let {
    active,
    choose,
  }: { active: Observation; choose: (row: Observation) => void } = $props();
  let status = $derived(rangeStatus(active));
  let source: HTMLDialogElement;
</script>

<div class="feature">
  <div class="summary" aria-live="polite">
    <h2>{active.name}</h2>
    <div class="measure">
      <strong>{active.value}</strong>{active.unit}
    </div>
    <span class="pill">{status}</span>
  </div>
  <div class="scale"><Range result={active} large /></div>
  <div class="source">
    <button
      aria-label="Expand sample report row"
      onclick={() => source.showModal()}
    >
      <span>Sample report · Page 1 <Expand /></span>
      <mark>
        <b>{active.name}</b><b>{active.value}</b><b>
          {active.unit}
        </b>{active.low}–{active.high}
      </mark>
    </button>
  </div>
</div>
<dialog bind:this={source} aria-label="Sample report">
  <div class="dialog-head">
    <h2>Sample report · Page 1</h2>
    <button
      class="icon"
      aria-label="Close report"
      onclick={() => source.close()}
    >
      <X />
    </button>
  </div>
  <p>Synthetic results · Dec 10, 2026</p>
  {#each results as row (row.name)}
    <button
      class={["row", { current: row.name === active.name }]}
      onclick={() => {
        choose(row);
        source.close();
      }}
    >
      <b>{row.name}</b><span>{row.value} {row.unit}</span><span>
        {row.low}–{row.high}
      </span>
    </button>
  {/each}
</dialog>

<style>
  .measure,
  .source button span,
  mark {
    display: flex;
    align-items: center;
  }
  .current {
    background: var(--selected);
  }
  .feature {
    display: grid;
    grid-template-columns: 26% 31% 43%;
    margin-top: 2.22rem;
    padding: 0 0 1.42rem 0.56rem;
    border-bottom: 1px solid var(--line);
  }
  .summary h2 {
    font: 680 1.4rem/1.2 var(--narrow);
    text-transform: uppercase;
    letter-spacing: -0.015em;
  }
  .measure {
    align-items: baseline;
    gap: 0.32rem;
    line-height: 1.1;
    white-space: nowrap;
  }
  strong {
    font-size: 1.7rem;
    letter-spacing: -0.05em;
  }
  .summary .measure {
    font-size: 1.35rem;
    gap: 0.68rem;
    margin-bottom: 0.22rem;
  }
  .summary strong {
    font-size: clamp(3.5rem, 5.9vw, 5rem);
    letter-spacing: -0.04em;
  }
  .pill {
    display: inline-block;
    padding: 0.27rem 0.8rem;
    border-radius: 2rem;
    background: #fff0bf;
    color: #3c3014;
  }
  .scale {
    align-self: center;
    margin: 2.1rem 14% 0 10%;
  }
  .source {
    border-left: 1px solid var(--line);
    padding-left: 1.3rem;
  }
  .source button {
    border: 1px solid var(--edge);
    border-radius: var(--radius);
    background: white;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    font-size: 0.83rem;
  }
  .source button:hover,
  .source button:focus-visible {
    border-color: var(--ink);
  }
  .source button span {
    justify-content: space-between;
    border-bottom: 1px solid #ebe8e4;
    padding: 0.65rem 1rem 0.65rem 1.34rem;
  }
  mark {
    background: var(--selected);
    justify-content: space-between;
    margin: 1.72rem 0.66rem 0;
    padding: 0.25rem 0.55rem;
    gap: 0.2rem;
    font-size: clamp(0.7rem, 1.12vw, 0.95rem);
    font-variant-numeric: tabular-nums;
  }
  .row {
    display: grid;
    grid-template-columns: 1.15fr 1fr auto;
    padding: 0.65rem 0.3rem;
    width: 100%;
    text-align: left;
    font-size: 0.9rem;
  }
  .row:hover {
    background: var(--lemon);
  }
  @media (max-width: 1150px) {
    .source {
      padding-left: 0.6rem;
    }
    mark {
      margin-inline: 0.25rem;
      padding-inline: 0.25rem;
    }
    .feature {
      grid-template-columns: 28% 29% 43%;
    }
    .summary .measure {
      gap: 0.4rem;
      font-size: 1.1rem;
    }
  }
  @media (max-width: 700px) {
    .feature {
      grid-template-columns: 52% 48%;
      row-gap: 1rem;
      margin-top: 1.6rem;
      padding: 0 0 1rem;
    }
    .source {
      grid-column: 1/-1;
      border: 0;
      padding: 0;
    }
    mark {
      font-size: 0.9rem;
      margin: 0.55rem;
      padding: 0.45rem;
    }
    .summary strong {
      font-size: 3.1rem;
    }
    .summary .measure {
      font-size: 1rem;
    }
  }
  @media (max-width: 360px) {
    .summary strong {
      font-size: 2.5rem;
    }
    .summary .measure {
      font-size: 0.9rem;
    }
    .scale {
      margin-right: 18%;
    }
  }
</style>
