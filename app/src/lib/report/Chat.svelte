<script lang="ts">
  import ArrowUpRight from "@lucide/svelte/icons/arrow-up-right";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import History from "@lucide/svelte/icons/history";
  import Maximize2 from "@lucide/svelte/icons/maximize-2";
  import Minimize2 from "@lucide/svelte/icons/minimize-2";
  import X from "@lucide/svelte/icons/x";
  import Plus from "@lucide/svelte/icons/plus";
  import { tick } from "svelte";
  import { results, rangeStatus, type Observation } from "./sample";
  let {
    name,
    active,
    wide,
    close,
    expand,
    select,
  }: {
    name: string;
    active: Observation;
    wide: boolean;
    close: () => void;
    expand: () => void;
    select: (result: Observation) => void;
  } = $props();
  type Turn = { question: string; matches: Observation[] };
  let chats = $state<Turn[][]>([[]]);
  let index = $state(0);
  let conversation = $derived(chats[index]);
  let history = $state(false);
  let draft = $state("");
  let log: HTMLDivElement;
  function start() {
    if (chats[0].length) chats.unshift([]);
    index = 0;
    history = false;
    draft = "";
  }
  // The design preview only looks up sample rows. It never sends questions to a model.
  async function ask(question: string) {
    const query = question.trim().toLowerCase();
    if (!query) return;
    const named = results.filter((row) =>
      new RegExp("\\b" + row.name + "\\b", "i").test(query),
    );
    const matches = named.length
      ? named
      : /panel|summary|summarize|all results/.test(query)
        ? results
        : /this|result|range|value/.test(query)
          ? [active]
          : [];
    conversation.push({ question: question.trim(), matches });
    draft = "";
    history = false;
    await tick();
    log.scrollTop = log.scrollHeight;
  }
</script>

<aside aria-label="Sample chat">
  <header>
    <h2>
      {history ? "History" : conversation.length ? "Sample chat" : "New chat"}
    </h2>
    {#if history || conversation.length}<button
        class="icon"
        aria-label="New chat"
        onclick={start}
      >
        <Plus />
      </button>{/if}
    <button
      class="icon"
      aria-label="Chat history"
      aria-pressed={history}
      onclick={() => (history = !history)}
    >
      <History />
    </button>
    <button
      class="icon"
      aria-label={wide ? "Restore chat" : "Expand chat"}
      onclick={expand}
    >
      {#if wide}<Minimize2 />{:else}<Maximize2 />{/if}
    </button>
    <button class="icon" aria-label="Close chat" onclick={close}><X /></button>
  </header>
  <div class="log" bind:this={log} aria-live="polite">
    {#if history}
      <p>Chats on this page</p>
      {#each chats as chat, i (chat)}
        {#if chat.length}<button
            class="inline"
            onclick={() => {
              index = i;
              history = false;
            }}
          >
            {chat[0].question}
          </button>{/if}
      {/each}
      {#if !chats.some((chat) => chat.length)}<p>No chats yet.</p>{/if}
    {:else if !conversation.length}
      <div class="prompts">
        <span aria-hidden="true">✦</span>
        {#each ["Explain this result", "Summarize the panel"] as prompt (prompt)}
          <button class="inline" onclick={() => ask(prompt)}>
            {prompt}<ArrowUpRight />
          </button>
        {/each}
      </div>
    {:else}
      {#each conversation as turn (turn)}
        <p class="question">{turn.question}</p>
        <p>Sample lookup</p>
        {#each turn.matches as row (row.name)}
          <button class="answer" onclick={() => select(row)}>
            <b>{row.name} · {row.value} {row.unit}</b><br />{rangeStatus(row)} · {row.low}–{row.high}
            {row.unit} ↗
          </button>
        {:else}
          <p>
            Try a biomarker name or “Summarize the panel”. This preview only
            shows sample results.
          </p>
        {/each}
      {/each}
    {/if}
  </div>
  <footer>
    <p>{name} · {active.name} in view</p>
    <form
      onsubmit={(e) => {
        e.preventDefault();
        ask(draft);
      }}
    >
      <textarea
        aria-label="Ask about sample results"
        placeholder="Ask anything…"
        bind:value={draft}
        onkeydown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
            e.preventDefault();
            ask(draft);
          }
        }}></textarea>
      <button class="icon" disabled={!draft.trim()} aria-label="Send question">
        <ArrowRight />
      </button>
    </form>
  </footer>
</aside>

<style>
  aside {
    height: 100%;
    max-width: 40rem;
    margin: auto;
    display: flex;
    flex-direction: column;
    padding: 1rem 0.75rem 0.88rem;
  }
  header {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    padding-left: 0.7rem;
  }
  h2 {
    margin-right: auto;
    font-size: 1.07rem;
    font-weight: 620;
    letter-spacing: -0.02em;
  }
  .log {
    flex: 1;
    overflow: auto;
    padding: 0.6rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    overflow-wrap: anywhere;
  }
  .log > * {
    flex: none;
  }
  .prompts {
    margin: auto;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.05rem;
  }
  .prompts span {
    font-size: 1.66rem;
    align-self: center;
    color: #cea437;
    margin-bottom: 1.1rem;
  }
  .inline {
    gap: 0.4rem;
    text-align: left;
  }
  .inline :global(svg) {
    width: 1em;
  }
  .question {
    align-self: end;
    padding: 0.6rem 0.8rem;
    border-radius: 0.8rem;
    background: var(--selected);
    margin: 1rem 0;
  }
  .answer {
    text-align: left;
    background: white;
    padding: 0.65rem 0.8rem;
    border-radius: var(--radius);
    font-size: 0.88rem;
  }
  .answer:hover,
  form button:hover:enabled {
    background: var(--lemon);
  }
  footer p,
  .log > p:not(.question) {
    font-size: 0.81rem;
    letter-spacing: 0;
    color: var(--muted);
    margin: 0 0.3rem 0.6rem;
  }
  form {
    background: white;
    border: 1px solid var(--line);
    border-radius: 1rem;
    padding: 0.7rem;
    display: flex;
    flex-direction: column;
  }
  form:focus-within {
    border-color: var(--ink);
  }
  textarea {
    flex: 1;
    min-height: 4.45rem;
    border: 0;
    resize: none;
    padding: 0.05rem 0.5rem;
    font-size: 0.94rem;
    outline: none;
  }
  form button {
    align-self: end;
    background: var(--gold);
    width: 2.6rem;
    height: 2.1rem;
  }
  form button:disabled {
    background: var(--lemon);
  }
  @media (max-width: 1150px) {
    header {
      gap: 0.1rem;
      padding-left: 0;
    }
    .inline {
      font-size: 0.93rem;
    }
  }
</style>
