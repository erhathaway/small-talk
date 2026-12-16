<script lang="ts">
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import ArrowUpRight from "@lucide/svelte/icons/arrow-up-right";
  import Distribution from "../lib/Distribution.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title
    >{data.signedIn
      ? "Account access · Small Talk"
      : "Small Talk · Lab review for providers"}</title
  >
</svelte:head>

{#if data.signedIn}
  <h1>Waiting for provider access</h1>
  <p>
    Your account is signed in. Refresh once your profile is ready, or contact
    the administrator.
  </p>
  <a href="/">Refresh</a>
{:else}
  <main class="poster">
    <header>
      <span>Small Talk</span>
      <nav aria-label="Get started">
        <a href="/sample">View sample report <ArrowUpRight /></a>
        <a class="signin" href="/login">Sign in <ArrowRight /></a>
      </nav>
    </header>
    <div class="art"><Distribution /></div>
    <div class="caption">
      <h1>Bloodwork Review</h1>
      <p>View each result alongside the lab’s reference range.</p>
    </div>
  </main>
{/if}

<style>
  .poster {
    --rule: 1px solid #413d36;
    background: #faf2e8;
    position: relative;
    isolation: isolate;
    display: grid;
    grid-template-rows: auto 1fr auto;
    min-height: 100dvh;
    overflow: clip;
    padding-bottom: 3.5svh;
    grid-template-columns: minmax(0, 1fr);
  }
  .art {
    container-type: size;
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  }
  .poster::after {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: url("../lib/paper.svg");
    mix-blend-mode: multiply;
    opacity: 0.1;
  }
  header,
  nav,
  nav a {
    display: flex;
    align-items: center;
  }
  header,
  .caption {
    margin-inline: 2.7vw;
    border-bottom: var(--rule);
  }
  header {
    justify-content: space-between;
    padding: 1vw 0;
  }
  header span {
    font: 400 3.1vw/1 var(--display);
    transform-origin: left;
    transform: scaleX(0.78);
    letter-spacing: -0.02em;
  }
  nav {
    gap: 3.4vw;
    font-size: max(1rem, 1.46vw);
  }
  nav a {
    gap: 0.3em;
    text-decoration: none;
    min-height: 44px;
    letter-spacing: -0.022em;
  }
  nav a:hover {
    text-decoration: underline;
  }
  nav a :global(svg) {
    width: 1em;
  }
  .signin {
    background: #ffea8e;
    padding: 0.44em 0.78em;
    border-radius: 0.45em;
  }
  .signin:hover {
    background: #ffdf58;
    text-decoration: none;
  }
  .caption {
    padding-bottom: 3.32vw;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .caption p {
    font-size: 2.19vw;
    line-height: 1.2;
    letter-spacing: -0.03em;
    max-width: 30vw;
    text-wrap: balance;
  }
  .caption h1 {
    font: 400 7.45vw/1.03 var(--display);
    -webkit-text-stroke: 0.018em;
    text-transform: uppercase;
    letter-spacing: -0.016em;
    text-wrap: balance;
  }
  @media (min-aspect-ratio: 5/3) and (min-width: 761px) {
    .poster {
      padding-bottom: 1.6svh;
    }
    .caption {
      padding-bottom: 1.4vw;
    }
    header {
      padding: 0.65vw 0;
    }
  }
  @media (max-width: 760px) {
    .poster {
      padding: 0 0 4svh;
    }
    header,
    .caption {
      margin-inline: 5vw;
    }
    header {
      padding: 1rem 0;
    }
    header span {
      font-size: clamp(1.25rem, 5.8vw, 2.2rem);
    }
    nav {
      font-size: clamp(0.88rem, 3vw, 1.1rem);
      gap: 3vw;
    }
    nav a {
      gap: 0.15em;
    }
    .signin {
      padding: 0.5em 0.7em;
      min-height: 2.6em;
    }
    .caption {
      padding: 1rem 0 1.65rem;
      display: grid;
      gap: 1rem;
    }
    .caption h1 {
      font-size: 12vw;
    }
    .caption p {
      font-size: clamp(1.14rem, 4.7vw, 1.55rem);
      max-width: 28ch;
    }
  }
  @media (max-width: 375px) {
    header span {
      font-size: 1.15rem;
    }
    nav {
      font-size: 0.78rem;
      gap: 0.6rem;
    }
    nav a:first-child :global(svg) {
      display: none;
    }
  }
</style>
