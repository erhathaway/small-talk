<script lang="ts">
  // Keep saved evidence and the assistant's short synthesis independently readable.
  import type { AiResearchCard } from "../../../../types/ai-research";
  let { job }: { job: AiResearchCard } = $props();
</script>

<section aria-label="Web research">
  <strong>
    {job.status === "failed"
      ? "Research failed"
      : job.status === "completed"
        ? "Research complete"
        : "Researching…"}
  </strong>
  {#if job.retryCount}<small>Attempt {job.retryCount + 1}</small>{/if}
  <h3>{job.question}</h3>
  {#if job.error}<p role="alert">
      {job.findings ? "Summary unavailable. " : ""}{job.error}
    </p>{/if}
  {#if job.findings}
    {#if job.summary}<p>{job.summary}</p>{:else if !job.error}<p>
        Preparing summary…
      </p>{/if}
    <details>
      <summary>Findings and sources ({job.findings.links.length})</summary>
      <p>{job.findings.text}</p>
      <ul>
        {#each job.findings.links as link (link.url)}<li>
            <a href={link.url} target="_blank" rel="noopener noreferrer">
              {link.title || link.url}
            </a>
          </li>{/each}
      </ul>
    </details>
  {/if}
</section>

<style>
  section {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 1rem;
    display: grid;
    gap: 0.55rem;
  }
  strong {
    font-size: 0.78rem;
    color: var(--muted);
  }
  h3 {
    margin: 0;
    font-size: 0.95rem;
  }
  p {
    white-space: pre-wrap;
  }
  summary {
    cursor: pointer;
    font-weight: 600;
  }
  details p {
    margin-top: 0.7rem;
  }
  ul {
    padding-left: 1.25rem;
  }
</style>
