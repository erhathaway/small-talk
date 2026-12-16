<script lang="ts">
  // Recheck on return to the workspace and follow jobs started in this tab
  // even when the provider moves to another client.
  import { onMount } from "svelte";
  import { aiNotices, type AiNotices } from "../../../../types/ai-research";
  let notices = $state<AiNotices>([]);
  let unavailable = $state(false);
  onMount(() => {
    let timer: ReturnType<typeof setTimeout>;
    let current: AbortController;
    async function refresh() {
      clearTimeout(timer);
      current?.abort();
      const request = (current = new AbortController());
      try {
        const response = await fetch("/ai-research/notifications", {
          signal: request.signal,
        });
        if (!response.ok) throw new Error();
        notices = aiNotices.parse(await response.json());
        unavailable = false;
      } catch {
        if (request.signal.aborted) return;
        unavailable = true;
      }
      // Poll every five seconds during research. Idle workspaces use focus events.
      if (notices.some((n) => n.pending)) timer = setTimeout(refresh, 5000);
    }
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("ai-research", refresh);
    return () => {
      current?.abort();
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("ai-research", refresh);
    };
  });
</script>

{#if notices.length || unavailable}
  <div aria-live="polite">
    {#if unavailable}<small>Research updates unavailable</small>{/if}
    {#each notices as notice (notice.id)}
      {#if !notice.seen}
        <a
          href={`/clients/${notice.clientId}/reports?tab=chat&conversation=${notice.conversationId}`}
        >
          {notice.status === "failed"
            ? "Research failed"
            : notice.status === "completed"
              ? "Research ready"
              : "Researching…"} <span aria-hidden="true">↗</span>
        </a>
      {/if}
    {/each}
  </div>
{/if}

<style>
  div {
    display: grid;
    gap: 0.45rem;
  }
  a,
  small {
    padding: 0.55rem 0.65rem;
    border-radius: var(--radius);
    background: var(--selected);
    font-size: 0.75rem;
    color: var(--ink);
    text-decoration: none;
  }
  a:hover {
    text-decoration: underline;
  }
</style>
