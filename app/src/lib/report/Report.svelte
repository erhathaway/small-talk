<script lang="ts">
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import MessageCircle from "@lucide/svelte/icons/message-circle";
  import X from "@lucide/svelte/icons/x";
  import { results, type Observation } from "./sample";
  import ResultDetail from "./ResultDetail.svelte";
  import ResultCard from "./ResultCard.svelte";
  import Chat from "./Chat.svelte";
  let { name }: { name: string } = $props();
  let active = $state<Observation>(results[0]);

  let section = $state("Reports");
  let notes = $state("");
  let mode = $state<"normal" | "closed" | "wide" | "open">("normal");

  let upload: HTMLDialogElement;
  let file = $state<File>();
  let preview = $derived(file ? URL.createObjectURL(file) : undefined);
  $effect(() => {
    // Release the local PDF when the selection changes or the dialog closes.
    const url = preview;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  });

  function choose(row: Observation) {
    active = row;
    section = "Reports";
  }
</script>

<div class={["shell", mode]}>
  <section class="sheet" aria-label="Sample workspace">
    <header>
      <a class="client" href="/clients">{name}<ChevronDown /></a>
      <button class="inline show" onclick={() => (mode = "open")}>
        <MessageCircle />Chat
      </button>
    </header>
    <nav aria-label="Client sections">
      {#each ["Overview", "Reports", "Notes"] as tab (tab)}
        <button aria-pressed={section === tab} onclick={() => (section = tab)}>
          {tab}
        </button>
      {/each}
      <button onclick={() => upload.showModal()}><ArrowUp />Upload PDF</button>
    </nav>
    {#if section === "Reports"}
      <div class="title">
        <h1>Comprehensive metabolic panel</h1>
        <p>Labcorp <span>Collected Dec 10, 2026</span></p>
      </div>
      <ResultDetail {active} {choose} />
      <div class="cards">
        {#each results as row (row.name)}
          <ResultCard {row} selected={active.name === row.name} {choose} />
        {/each}
      </div>
    {:else if section === "Overview"}
      <div class="title">
        <h1>Client overview</h1>
        <p>Sample client · {name}</p>
      </div>
      <button class="overview surface" onclick={() => (section = "Reports")}>
        <b>Comprehensive metabolic panel</b><span>
          Labcorp · Dec 10, 2026 · {results.length} results
        </span>
      </button>
    {:else}
      <div class="title">
        <h1>Notes</h1>
        <p>Sample draft · Cleared when you leave this page</p>
      </div>
      <textarea
        rows="10"
        aria-label="Sample notes"
        placeholder="Add a note…"
        bind:value={notes}></textarea>
    {/if}
  </section>
  <div class="chat">
    <Chat
      {name}
      {active}
      wide={mode === "wide"}
      close={() => (mode = "closed")}
      expand={() => (mode = mode === "wide" ? "open" : "wide")}
      select={(row) => {
        choose(row);
        mode = "normal";
      }}
    />
  </div>
</div>
<dialog
  bind:this={upload}
  aria-label="Upload PDF"
  onclose={() => {
    file = undefined;
  }}
>
  <div class="dialog-head">
    <h2>Preview a PDF</h2>
    <button
      class="icon"
      aria-label="Close preview"
      onclick={() => upload.close()}
    >
      <X />
    </button>
  </div>
  <p>
    Use a synthetic report. This preview stays on your device. No file is
    uploaded or parsed.
  </p>
  <input
    type="file"
    aria-label="Select a sample PDF"
    accept="application/pdf"
    onchange={(e) => {
      const selected = e.currentTarget.files?.[0];
      file = selected?.type === "application/pdf" ? selected : undefined;
      e.currentTarget.value = "";
    }}
  />
  {#if file && preview}<a
      href={preview}
      target="_blank"
      rel="noreferrer"
      class="action"
    >
      Open {file.name}
    </a>{/if}
</dialog>

<style>
  .shell {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 27vw;
    min-height: 100dvh;
    background: var(--canvas);
  }
  .sheet {
    min-width: 0;
    background: var(--paper);
    border: 1px solid var(--edge);
    border-left: 0;
    border-radius: 0 1.35rem 1.35rem 0;
    padding: 0.72rem 1.18rem 1.85rem var(--pad);
  }
  header,
  .client,
  nav,
  nav button {
    display: flex;
    align-items: center;
  }
  header {
    justify-content: space-between;
    padding-left: 0.36rem;
  }
  .client {
    gap: 0.75rem;
    font-size: 1.75rem;
    font-weight: 610;
    line-height: 1.3;
    text-decoration: none;
    letter-spacing: -0.035em;
  }
  .client :global(svg) {
    width: 0.84em;
    stroke-width: 2.3;
  }
  nav {
    gap: 1.35rem;
    border-bottom: 1px solid var(--line);
  }
  nav button {
    position: relative;
    padding: 0.5rem 0.35rem 0.65rem;
    gap: 0.34rem;
    white-space: nowrap;
  }
  nav button :global(svg) {
    width: 1em;
  }
  nav button[aria-pressed="true"] {
    font-weight: 720;
  }
  nav button[aria-pressed="true"]::after,
  nav button:hover::after {
    position: absolute;
    content: "";
    inset: auto 0 -1px;
    height: 0.23rem;
    border-radius: 0.1rem 0.1rem 0 0;
    background: currentColor;
  }
  nav button:hover::after {
    opacity: 0.35;
  }
  .title {
    margin: 1.78rem 0.4rem 0;
  }
  h1 {
    font: 400 1.96rem/1.18 var(--display);
    letter-spacing: 0.018em;
    word-spacing: 0.04em;
    text-transform: uppercase;
  }
  .title p {
    margin-top: 0.38rem;
  }
  .title span {
    margin-left: 0.6rem;
    border-left: 1px solid;
    padding-left: 0.8rem;
    line-height: 1;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.6rem;
    margin-top: 1.85rem;
  }
  .overview,
  textarea {
    margin-top: 1.5rem;
    width: 100%;
    gap: 0.5rem;
  }
  .action {
    margin-top: 1rem;
    overflow-wrap: anywhere;
  }
  .chat {
    position: sticky;
    top: 0;
    height: 100dvh;
    min-width: 0;
  }
  .closed,
  .wide {
    grid-template-columns: 1fr;
  }
  .closed .chat,
  .wide .sheet,
  .show {
    display: none;
  }
  .closed .show {
    display: flex;
  }
  .closed .sheet {
    border: 0;
    border-radius: 0;
  }

  @media (max-width: 1150px) {
    .shell:not(.wide, .closed) {
      grid-template-columns: minmax(0, 1fr) 26vw;
    }
  }
  @media (max-width: 970px) {
    .shell:not(.wide, .closed) {
      grid-template-columns: 1fr;
    }
    .shell:not(.open, .wide) .chat {
      display: none;
    }
    .show {
      display: flex;
    }
    .open .chat,
    .wide .chat {
      position: fixed;
      inset: 0 0 0 auto;
      width: min(100%, 27rem);
      z-index: 2;
      background: var(--canvas);
      box-shadow: -9px 0 40px #41342425;
    }
    .wide .chat {
      width: 100%;
    }
  }
  @media (max-width: 700px) {
    .shell {
      min-height: calc(100dvh - 3rem);
    }
    .sheet {
      border: 0;
      border-radius: 0;
      padding: 1rem;
    }
    header {
      padding: 0;
    }
    nav {
      gap: 0;
      justify-content: space-between;
    }
    nav button {
      padding: 0.9rem 0.1rem;
      font-size: 0.92rem;
      gap: 0.1rem;
    }
    .title {
      margin: 1.5rem 0 0;
    }
    h1 {
      font-size: 1.6rem;
      text-wrap: balance;
    }
    .cards {
      grid-template-columns: 1fr;
      margin-top: 1rem;
    }
    .client {
      font-size: 1.55rem;
    }
  }
  @media (max-width: 350px) {
    nav button {
      font-size: 0.8rem;
    }
    .title p {
      font-size: 0.88rem;
    }
  }
</style>
