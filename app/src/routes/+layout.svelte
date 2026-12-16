<script lang="ts">
  import "../app.css";
  import type { LayoutProps } from "./$types";

  let { children, data }: LayoutProps = $props();
</script>

<header>
  <a href="/" class="brand">Small Talk</a>
  <nav>
    {#if data.development}<span class="sample">
        Local · {data.admin ? "Admin" : "Provider"}
      </span>{/if}
    {#if data.provider}<a href="/clients">Clients</a>{/if}
    {#if data.admin}<a href="/admin">Admin</a>{/if}
    {#if data.signedIn && !data.development}<form
        method="POST"
        action="/logout"
      >
        <button>Sign out</button>
      </form>{/if}
  </nav>
</header>

<main>
  {@render children()}
</main>

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding-block: 1.25rem;
    border-bottom: 1px solid var(--line);
  }

  .brand {
    font-size: 1.25rem;
    font-weight: 650;
    letter-spacing: -0.04em;
  }

  .sample {
    color: var(--muted);
    font-size: 0.875rem;
  }

  main {
    padding-block: clamp(2rem, 8vh, 5rem);
  }
</style>
