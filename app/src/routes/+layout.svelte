<script lang="ts">
  import "../app.css";
  import type { LayoutProps } from "./$types";

  let { children }: LayoutProps = $props();
</script>

<header>
  <span class="brand">Small Talk</span>
  <span class="sample">Sample workspace</span>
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
