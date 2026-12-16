<script lang="ts">
  import "../app.css";
  import Users from "@lucide/svelte/icons/users";
  import User from "@lucide/svelte/icons/user";
  import Files from "@lucide/svelte/icons/files";
  import Shield from "@lucide/svelte/icons/shield";
  import { page } from "$app/state";
  import type { LayoutProps } from "./$types";
  let { children, data }: LayoutProps = $props();
  let account = $state<HTMLDialogElement>();
  let workspace = $derived(
    page.route.id === "/sample" ||
      page.route.id?.endsWith("/[clientId]/reports"),
  );
</script>

{#if page.route.id === "/(auth)/login" || (page.route.id === "/" && !data.signedIn)}
  {@render children()}
{:else}
  <aside aria-label="Workspace">
    <a href="/" class="brand">Small Talk</a>
    <nav>
      {#if data.admin}<a class="inline" href="/admin" aria-label="Admin">
          <Shield /><span>Admin</span>
        </a>
        <a class="inline" href="/admin/extractions" aria-label="Extractions">
          <Files /><span>Extractions</span>
        </a>{/if}
      {#if data.provider || !data.admin}<a
          class="inline"
          href="/clients"
          aria-label="Clients"
        >
          <Users /><span>Clients</span>
        </a>{/if}
    </nav>
    <button
      class="inline"
      aria-label="Account"
      onclick={() => account?.showModal()}
    >
      <User /><span>Account</span>
    </button>
  </aside>
  <main>
    {#if workspace}{@render children()}{:else}<div
        class={[
          "page",
          {
            extractions: page.url.pathname.startsWith("/admin/extractions"),
            admin: page.route.id?.startsWith("/(admin)/"),
          },
        ]}
      >
        {@render children()}
      </div>{/if}
  </main>
  <dialog bind:this={account} aria-label="Account">
    <div class="dialog-head">
      <h2>Account</h2>
      <button class="inline" onclick={() => account?.close()}>Close</button>
    </div>
    {#if data.provider}<p>
        <a href="/account" onclick={() => account?.close()}>Manage account</a>
      </p>{/if}
    {#if data.development}<p>
        Local development · {data.admin ? "Administrator" : "Provider"}
      </p>
    {:else if data.signedIn}<form method="POST" action="/logout">
        <button class="action">Sign out</button>
      </form>
    {:else}<a class="action" href="/login" onclick={() => account?.close()}>
        Sign in
      </a>{/if}
  </dialog>
{/if}

<style>
  aside {
    position: fixed;
    inset: 0 auto 0 0;
    width: var(--rail);
    background: var(--lemon);
    border-right: 1px solid #ebd98b;
    display: flex;
    align-items: start;
    flex-direction: column;
    padding: 0.95rem 0.55rem 1.5rem;
    gap: 2rem;
  }
  .brand {
    font: 380 1.64rem/1.4 var(--narrow);
    letter-spacing: -0.025em;
    margin-inline: auto;
    text-decoration: none;
  }
  nav {
    display: grid;
    gap: 0.3rem;
  }
  aside button {
    margin-top: auto;
  }
  .inline {
    font-size: 0.97rem;
  }
  main {
    margin-left: var(--rail);
    min-height: 100dvh;
    background: var(--paper);
  }
  .page {
    max-width: 46rem;
    margin: auto;
    padding: clamp(2rem, 8vh, 5rem) var(--pad);
  }
  .page.admin {
    max-width: 54rem;
  }
  .page.extractions {
    max-width: 78rem;
    padding-block: clamp(1.5rem, 5vh, 3.5rem);
  }
  .page :global(p) {
    margin-block: 1rem;
  }
  @media (min-width: 701px) and (max-width: 1050px) {
    aside {
      align-items: center;
    }
    .inline span {
      display: none;
    }
    .brand {
      font-size: 1.15rem;
      line-height: 1.05;
      text-align: center;
    }
  }
  @media (max-width: 700px) {
    aside {
      position: static;
      width: auto;
      flex-direction: row;
      align-items: center;
      gap: 0.25rem;
      padding: 0.4rem 0.65rem;
      border: 0;
    }
    .brand {
      margin: 0 auto 0 0.35rem;
      font-size: 1.35rem;
    }
    .inline span {
      display: none;
    }
    aside button {
      margin: 0;
    }
    nav {
      display: flex;
    }
    main {
      min-height: calc(100dvh - 3rem);
    }
  }
</style>
