<script lang="ts">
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
            <span>
              {client.name}
              <span class="identifier">· ID {client.id.slice(0, 8)}</span>
            </span>
            {#if client.sample}<small>Sample report</small>{/if}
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
  a span {
    margin-right: auto;
    overflow-wrap: anywhere;
  }
  small {
    background: var(--lemon);
    padding: 0.24em 0.65em;
    border-radius: 1rem;
    white-space: nowrap;
    font-size: 0.8rem;
    font-weight: 450;
  }
</style>
