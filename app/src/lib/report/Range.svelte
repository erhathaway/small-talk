<script lang="ts">
  import { position, type Observation } from "./sample";
  let { result, large = false }: { result: Observation; large?: boolean } =
    $props();
  let point = $derived(position(result));
</script>

<div
  class={["range", { large }]}
  style:--point={point + "%"}
  aria-hidden="true"
>
  <div class="track"><i></i></div>
  <span>{result.low}</span><span>{result.high}</span>
  {#if large && point > 20 && point < 80}<span class="reading">
      {result.value}
    </span>{/if}
</div>

<style>
  .range {
    position: relative;
    padding-top: 0.7rem;
    height: 2.55rem;
    font-size: 0.87rem;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.035em;
  }
  .track {
    position: relative;
    height: 0.33rem;
    background: linear-gradient(90deg, #fae38c, var(--gold));
    margin-bottom: 0.52rem;
  }
  .track::before,
  .track::after,
  i {
    position: absolute;
    content: "";
    background: var(--ink);
    top: 50%;
    transform: translate(-50%, -50%);
    height: 0.95rem;
    width: 2px;
  }
  .track::after {
    left: 100%;
  }
  i {
    left: var(--point);
    border-radius: 50%;
    height: 0.63rem;
    width: 0.63rem;
  }
  span {
    position: absolute;
    transform: translateX(-50%);
  }
  span:nth-of-type(2) {
    left: 100%;
  }
  .reading {
    left: var(--point);
  }
  .large {
    font-size: 0.94rem;
  }
  .large .track {
    height: 0.39rem;
    margin-bottom: 0.65rem;
  }
  .large i {
    width: 0.72rem;
    height: 0.72rem;
  }
</style>
