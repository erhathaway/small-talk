<script lang="ts">
  // Page concerns link to the original PDF. Field concerns are also marked
  // on the readings themselves, including when a PDF is unavailable here.
  import type { PageData } from "./$types";
  let {
    warnings,
    source,
  }: { warnings: PageData["readings"][number]["warnings"]; source?: string } =
    $props();
  let entries = $derived([
    ...warnings.pages,
    ...warnings.fields.map((message) => ({
      page: null,
      message,
      comments: [],
    })),
  ]);
</script>

{#snippet entry(item: (typeof entries)[number])}
  <p>
    {#if item.page}
      {#if source}
        <a
          href={source + "#page=" + item.page}
          target="_blank"
          rel="noreferrer"
        >
          Page {item.page}
        </a>
      {:else}
        Page {item.page}
      {/if}
      ·
    {/if}
    {item.message}
  </p>
  {#if item.comments.length}
    <details class="preview">
      <summary>
        Show unverified comment{item.comments.length > 1 ? "s" : ""}
      </summary>
      <div>
        <strong>Unverified transcription</strong>
        <p>Compare this text with the original PDF before using it.</p>
        {#each item.comments as comment (comment)}
          <blockquote>{comment}</blockquote>
        {/each}
      </div>
    </details>
  {/if}
{/snippet}

{#if entries.length}
  <aside aria-label="Check against the original PDF">
    {@render entry(entries[0])}
    {#if entries.length > 1}
      <details>
        <summary>More to review ({entries.length - 1})</summary>
        {#each entries.slice(1) as item (item.page ?? item.message)}
          {@render entry(item)}
        {/each}
      </details>
    {/if}
  </aside>
{/if}

<style>
  aside {
    margin: 0 0 0.8rem;
    padding: 0.62rem 0.85rem;
    border-radius: 0.55rem;
    background: var(--selected);
    font-size: 0.8rem;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  p {
    margin: 0;
  }
  a,
  summary {
    color: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  a {
    text-decoration: underline;
    text-underline-offset: 0.16em;
  }
  details,
  details p {
    margin-top: 0.35rem;
  }
  .preview div {
    margin-top: 0.45rem;
    background: var(--surface);
    padding: 0.75rem;
    border-radius: 0.45rem;
  }
  .preview strong {
    color: #784508;
  }
  blockquote {
    white-space: pre-wrap;
    margin: 0.6rem 0 0;
    padding-left: 0.7rem;
    border-left: 2px solid var(--gold);
    max-height: 14rem;
    overflow: auto;
  }
</style>
