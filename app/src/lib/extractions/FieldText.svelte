<script lang="ts">
  // Keep the extraction status in place of the field it describes.
  // Overview adds a label where the table would have a column heading.
  import CircleHelp from "@lucide/svelte/icons/circle-help";
  import type { fieldReview } from "../server/extraction-results";
  const id = $props.id();
  let {
    text,
    review,
    label,
    source,
    field,
  }: {
    text: string;
    review: ReturnType<typeof fieldReview>;
    label?: string;
    source?: string;
    field: string;
  } = $props();
</script>

{#if review}
  <button
    type="button"
    class="pill"
    popovertarget={id}
    aria-label={"Review " + field + " · " + text}
  >
    <CircleHelp size={13} aria-hidden="true" />
    <span>{label ? label + " · " : ""}{text}</span>
  </button>
  <span {id} popover="auto" role="group" aria-label={field}>
    <span class="top">
      <strong>{field} · {text}</strong>
      <button type="button" popovertarget={id} popovertargetaction="hide">
        Close
      </button>
    </span>
    {#if review.candidates.length}
      <span>
        Unverified transcription. Check the original PDF before using it.
      </span>
      {#each review.candidates as candidate (candidate)}
        <span class="candidate">{candidate}</span>
      {/each}
    {:else}
      <span>
        No readable value was saved for this field. Check the original PDF.
      </span>
    {/if}
    {#if source}
      {#each review.pages as page (page)}
        <a href={source + "#page=" + page} target="_blank" rel="noreferrer">
          Open PDF page {page}
        </a>
      {:else}
        <a href={source} target="_blank" rel="noreferrer">Open original PDF</a>
      {/each}
    {/if}
  </span>
{:else}
  {text}
{/if}

<style>
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    max-width: 100%;
    vertical-align: middle;
    padding: 0.18rem 0.48rem;
    border: 1px solid #ebcd87;
    border-radius: 1rem;
    background: #fff4d7;
    color: #784508;
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: normal;
    line-height: 1.35;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .pill :global(svg) {
    flex-shrink: 0;
  }
  .pill:hover,
  .pill:focus-visible {
    border-color: #784508;
  }
  [popover] {
    width: min(23rem, 90vw);
    max-height: 75vh;
    margin: auto;
    padding: 1rem;
    border: 1px solid var(--line);
    border-radius: 0.85rem;
    background: var(--surface);
    color: var(--ink);
    box-shadow: 0 10px 38px #23190924;
    font-size: 0.875rem;
    line-height: 1.5;
    font-weight: 400;
    letter-spacing: normal;
    text-align: left;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  [popover]::backdrop {
    background: #221e1729;
  }
  .top {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    align-items: baseline;
    margin-bottom: 0.5rem;
  }
  .top strong {
    color: #784508;
  }
  .top button,
  a {
    text-decoration: underline;
  }
  .candidate {
    display: block;
    margin-top: 0.55rem;
    padding: 0.6rem;
    background: var(--selected);
    white-space: pre-wrap;
    border-radius: 0.4rem;
  }
  a {
    display: inline-block;
    margin: 0.75rem 0.8rem 0 0;
  }
</style>
