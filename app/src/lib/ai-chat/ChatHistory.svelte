<script lang="ts">
  // Only the opening question and activity date are needed here. The
  // floating reader loads messages when the provider selects a chat.
  import Message from "@lucide/svelte/icons/message-square";
  import NewChat from "@lucide/svelte/icons/square-pen";
  import Arrow from "@lucide/svelte/icons/arrow-up-right";
  import type { AiThreadList } from "../../../../types/ai-conversations";

  let {
    threads,
    show,
  }: {
    threads: AiThreadList;
    show: (id: string | null) => void;
  } = $props();
  const date = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
</script>

<section aria-label="AI Chat History">
  <header>
    <h2>
      {threads.length}
      {threads.length === 1 ? "conversation" : "conversations"}
    </h2>
    <button class="action" aria-haspopup="dialog" onclick={() => show(null)}>
      <NewChat />New chat
    </button>
  </header>
  {#if threads.length}
    <ul>
      {#each threads as thread (thread.id)}
        <li>
          <button
            class="row"
            aria-haspopup="dialog"
            onclick={() => show(thread.id)}
          >
            <span class="icon"><Message /></span>
            <span class="title">{thread.title || "New conversation"}</span>
            <time datetime={thread.updatedAt}>
              {date.format(new Date(thread.updatedAt))}
            </time>
            <Arrow />
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <div class="empty">
      <Message />
      <h3>No chats yet</h3>
      <p>Send your first question to start a conversation here.</p>
    </div>
  {/if}
</section>

<style>
  section {
    max-width: 52rem;
    margin: 1.8rem auto 0;
    padding-bottom: 6rem;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }
  h2,
  h3 {
    font-size: 1.08rem;
    font-weight: 600;
    letter-spacing: -0.03em;
  }
  .action {
    white-space: nowrap;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    border-top: 1px solid var(--edge);
  }
  li {
    border-bottom: 1px solid var(--line);
  }
  .row {
    display: grid;
    width: 100%;
    grid-template-columns: auto minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 0.9rem;
    text-align: left;
    padding: 1rem 0.6rem;
  }
  .row:hover,
  .row:focus-visible {
    background: var(--selected);
  }
  .icon {
    display: grid;
    place-items: center;
    width: 2.3rem;
    height: 2.3rem;
    border-radius: 50%;
    background: #e9ecfa;
    color: #35457d;
  }
  .title {
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
    font-weight: 550;
  }
  time,
  p {
    color: var(--muted);
    font-size: 0.85rem;
  }
  .empty {
    padding: 3rem 1rem;
    border-top: 1px solid var(--line);
    text-align: center;
  }
  h3 {
    margin: 0.5rem 0;
  }
  @media (max-width: 650px) {
    .row {
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 0.2rem 0.7rem;
      padding-inline: 0;
    }
    .icon,
    .row > :global(svg) {
      grid-row: 1 / 3;
    }
    .row > :global(svg) {
      grid-column: 3;
    }
    time {
      grid-column: 2;
    }
  }
</style>
