<script lang="ts">
  let { panel = false }: { panel?: boolean } = $props();
</script>

<div class={["print", { panel }]} aria-hidden="true"></div>

<style>
  /* Frame rows 112–775 of the 1536 × 1024 print. All lettering is live HTML. */
  .print {
    place-self: center;
    aspect-ratio: 1536 / 664;
    width: 100%;
    background: url("./cobalt-print.png") no-repeat center 31.111% / 100% auto;
    mask-image: linear-gradient(transparent, black 4%, black 96%, transparent);
  }

  @media (min-width: 761px) and (min-aspect-ratio: 5/3) {
    .print:not(.panel) {
      mask-image:
        linear-gradient(transparent, black 4%, black 96%, transparent),
        linear-gradient(
          to right,
          transparent,
          black 2.6%,
          black 97.4%,
          transparent
        );
      mask-composite: intersect;
    }
  }
  @media (max-width: 760px) {
    .print:not(.panel) {
      width: clamp(100%, 85svh, 190%);
    }
  }
  /* Fit the print into the space left between the masthead and caption. */
  .print:not(.panel) {
    max-width: 220cqh;
  }
  .panel {
    width: min(125svh, 180%);
  }
  @media (max-width: 700px) and (min-height: 501px) {
    .panel {
      width: min(112%, 48svh);
      margin: 0.65rem 0;
    }
  }
  @media (max-width: 700px) and (min-height: 501px) and (max-height: 640px) {
    .panel {
      display: none;
    }
  }
</style>
