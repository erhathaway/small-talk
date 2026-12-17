<script lang="ts">
  // Each disclosure belongs to one issue, even when two readers flagged
  // the same page. Page links use the selected run’s protected PDF endpoint.
  import type { PageData } from "./$types";
  let { issues, source }: { issues: PageData["issues"]; source: string } =
    $props();
</script>

{#each issues as issue, i (i)}
  <details>
    <summary>{issue.title}</summary>
    <div class="evidence">
      <p>{issue.detail}</p>
      {#if issue.readings.length}
        <div class="readings">
          {#each issue.readings as reading, index (index)}
            <div class="reading">
              <strong>{reading.label}</strong>
              <blockquote>{reading.text}</blockquote>
            </div>
          {/each}
        </div>
      {/if}
      <div class="links">
        {#each issue.pages as page (page)}
          <a href={source + "#page=" + page} target="_blank" rel="noreferrer">
            Open PDF page {page}
          </a>
        {:else}
          <a href={source} target="_blank" rel="noreferrer">
            Open original PDF
          </a>
        {/each}
      </div>
    </div>
  </details>
{:else}
  <span>No review issues recorded.</span>
{/each}

<style>
  details {
    font-size: 0.85rem;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  details + details {
    border-top: 1px solid var(--line);
  }
  summary {
    cursor: pointer;
    padding: 0.8rem 0;
    font-weight: 550;
  }
  summary::marker {
    color: var(--muted);
  }
  .evidence {
    display: grid;
    gap: 0.65rem;
    margin-bottom: 0.85rem;
    padding: 0.85rem;
    border-radius: 0.6rem;
    background: var(--paper);
  }
  p,
  blockquote {
    margin: 0;
  }
  .readings {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
    gap: 0.6rem;
  }
  .reading {
    background: var(--surface);
    padding: 0.7rem;
    border-radius: 0.45rem;
  }
  strong {
    color: #784508;
    font-size: 0.78rem;
  }
  blockquote {
    margin-top: 0.25rem;
    white-space: pre-wrap;
    max-height: 16rem;
    overflow: auto;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
  }
  a {
    font-weight: 550;
    text-decoration: underline;
    text-underline-offset: 0.16em;
  }
</style>
