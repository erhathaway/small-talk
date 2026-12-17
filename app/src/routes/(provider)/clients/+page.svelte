<script lang="ts">
  // Filter the provider's client list without reloading activity counts.
  import MessagesSquare from "@lucide/svelte/icons/messages-square";
  import FileText from "@lucide/svelte/icons/file-text";
  import Search from "@lucide/svelte/icons/search";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import type { PageProps } from "./$types";

  let dialog: HTMLDialogElement;
  let { data, form }: PageProps = $props();
  let query = $state("");

  function searchable(name: string) {
    return name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  }

  let term = $derived(searchable(query.trim()));
  let matches = $derived(
    data.clients.filter(
      (client) =>
        searchable(client.name).includes(term) ||
        client.id.slice(0, 8).includes(term),
    ),
  );
</script>

<svelte:head><title>Clients · Small Talk</title></svelte:head>

<header>
  <h1>Clients</h1>
  <span role="status">
    {matches.length}{#if term}
      of {data.clients.length}{/if}
    {data.clients.length === 1 ? "client" : "clients"}
  </span>
  <button class="action" onclick={() => dialog.showModal()}>
    + New client
  </button>
</header>
{#if form?.message}<p role="alert">{form.message}</p>{/if}
<dialog
  onclose={() => dialog.querySelector("form")?.reset()}
  bind:this={dialog}
  aria-label="New client"
>
  <div class="dialog-head">
    <h2>New client</h2>
    <button class="inline" onclick={() => dialog.close()}>Cancel</button>
  </div>
  <form method="POST" action="?/create">
    <label>
      Display name (optional)<input
        name="name"
        maxlength="120"
        placeholder="Client name"
      />
    </label>
    <p>Use synthetic client information only.</p>
    <button class="action">Create client</button>
  </form>
</dialog>

{#if data.clients.length}
  <label>
    <Search />
    <input
      type="search"
      aria-label="Search clients by name"
      placeholder="Search by name"
      bind:value={query}
    />
  </label>
  {#if matches.length}
    <ul>
      {#each matches as client (client.id)}
        <li>
          <a href="/clients/{client.id}/reports">
            <span class="identity">
              {client.name}
              <span class="identifier">· ID {client.id.slice(0, 8)}</span>
            </span>
            <span class="activity">
              <span title="Saved conversations">
                <MessagesSquare aria-hidden="true" />{client.chatCount} AI {client.chatCount ===
                1
                  ? "chat"
                  : "chats"}
              </span>
              <span title="Unique PDFs with a completed extraction">
                <FileText aria-hidden="true" />{client.pdfCount}
                {client.pdfCount === 1 ? "PDF" : "PDFs"} extracted
              </span>
            </span>
            <ArrowRight />
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <p>No clients match your search.</p>
  {/if}
{:else}
  <p>No clients assigned.</p>
{/if}

<style>
  header,
  a {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  header {
    flex-wrap: wrap;
    justify-content: space-between;
    margin-bottom: 1.4rem;
  }
  h1 {
    font: 400 2.7rem/1.15 var(--display);
    letter-spacing: -0.02em;
    text-transform: uppercase;
  }
  header span,
  label {
    color: var(--muted);
    font-size: 0.92rem;
  }
  header span {
    margin-right: auto;
  }
  label {
    position: relative;
  }
  label :global(svg) {
    position: absolute;
    left: 0.9rem;
    top: 50%;
    transform: translateY(-50%);
  }
  input {
    padding-left: 2.65rem;
    font-size: max(16px, 1rem);
  }
  ul {
    padding: 0;
    margin: 1.25rem 0 0;
    list-style: none;
    border-top: 1px solid var(--edge);
  }
  li {
    border-bottom: 1px solid var(--line);
  }
  a {
    color: inherit;
    text-decoration: none;
    font-weight: 540;
    padding: 0.98rem 0.65rem;
  }
  a:hover,
  a:focus-visible {
    background: #fff6c9;
  }
  .identifier {
    font-size: 0.8rem;
    color: var(--muted);
    font-weight: 400;
  }
  .identity {
    margin-right: auto;
    overflow-wrap: anywhere;
  }
  .activity,
  .activity span {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .activity {
    flex-wrap: wrap;
  }
  .activity span {
    padding: 0.32rem 0.68rem;
    border-radius: 2rem;
    background: #e9ecfa;
    color: #35457d;
    font-size: 0.8rem;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .activity span + span {
    background: #e0eee6;
    color: #23533e;
  }
  .activity :global(svg) {
    width: 1.18em;
    height: 1.18em;
  }
  @media (max-width: 900px) {
    a {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.55rem 0.25rem;
      padding-inline: 0;
    }
    .activity {
      grid-column: 1 / -1;
      grid-row: 2;
    }
  }
</style>
