<script lang="ts">
  // Keep one reader for this client across workspace tabs. Mount it only
  // on first use so opening a report doesn't load conversation history.
  import { tick } from "svelte";
  import Sparkles from "@lucide/svelte/icons/sparkles";
  import Chat from "./Chat.svelte";

  let {
    clientId,
    name,
    extractionId,
    initial,
    enabled,
    admin,
  }: {
    clientId: string;
    name: string;
    extractionId?: string;
    initial?: string;
    enabled: boolean;
    admin: boolean;
  } = $props();

  let mounted = $state(false);
  let open = $state(false);
  let wide = $state(false);
  let launcher = $state<HTMLButtonElement>();
  let panel = $state<HTMLDivElement>();
  let reader = $state<Chat>();
  // Research notices link to the originating thread, even on another client.
  $effect(() => {
    if (initial) void show(initial);
  });

  // A phone keyboard can shrink the visual viewport while the layout
  // viewport stays tall. Keep the composer above the keyboard in that case.
  function fitViewport(node: HTMLDivElement) {
    const viewport = window.visualViewport;
    if (!viewport) return;
    function fit() {
      if (!viewport) return;
      node.style.setProperty("--view-height", viewport.height + "px");
      node.style.setProperty("--view-top", viewport.offsetTop + "px");
    }
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }

  export async function show(id?: string | null) {
    open = true;
    mounted = true;
    await tick();
    panel?.focus({ preventScroll: true });
    reader?.reveal(id);
  }

  async function minimize() {
    open = false;
    await tick();
    launcher?.focus({ preventScroll: true });
  }

  function escape(event: KeyboardEvent) {
    if (
      event.key !== "Escape" ||
      !open ||
      event.defaultPrevented ||
      document.querySelector("dialog[open]")
    )
      return;
    if (event.target instanceof HTMLSelectElement) return;
    void minimize();
  }
</script>

<svelte:window onkeydown={escape} />
{#if !open}
  <button
    class="launcher"
    bind:this={launcher}
    onclick={() => show()}
    aria-label={"Open Small Talk chat for " + name}
    aria-haspopup="dialog"
    aria-controls="client-chat"
  >
    <Sparkles /> Ask Small Talk
  </button>
{/if}
<div
  id="client-chat"
  bind:this={panel}
  hidden={!open}
  {@attach open ? fitViewport : undefined}
  class="floating"
  class:wide
  role="dialog"
  aria-label={"Small Talk with " + name}
  tabindex="-1"
>
  {#if mounted}
    <Chat
      bind:this={reader}
      {clientId}
      {name}
      {extractionId}
      {enabled}
      {admin}
      visible={open}
      {wide}
      resize={() => (wide = !wide)}
      {minimize}
    />
  {/if}
</div>

<style>
  .launcher,
  .floating {
    --offset: clamp(1rem, 2vw, 2rem);
    position: fixed;
    z-index: 30;
    right: calc(var(--offset) + env(safe-area-inset-right));
    bottom: calc(var(--offset) + env(safe-area-inset-bottom));
  }
  .launcher {
    display: flex;
    align-items: center;
    gap: 0.62rem;
    padding: 0 1.24rem;
    height: 3.5rem;
    border-radius: 3rem;
    background: var(--ink);
    color: white;
    font-weight: 600;
    font-size: 0.93rem;
    letter-spacing: -0.025em;
    box-shadow:
      0 2px 5px #24180522,
      0 9px 24px #24180526;
    transition:
      transform 0.18s,
      box-shadow 0.18s;
  }
  .launcher :global(svg) {
    color: var(--lemon);
    width: 1.34rem;
    height: 1.34rem;
  }
  .launcher:hover {
    transform: translateY(-2px);
    box-shadow:
      0 3px 6px #24180526,
      0 12px 24px #24180533;
  }
  .launcher:active {
    transform: scale(0.97);
  }
  .floating {
    width: min(27rem, 450px, calc(100vw - 2 * var(--offset)));
    height: min(
      40rem,
      690px,
      calc(100dvh - 2 * var(--offset) - env(safe-area-inset-bottom))
    );
    background: var(--paper);
    border: 1px solid #33291a30;
    border-radius: 1.4rem;
    box-shadow:
      0 2px 8px #34220412,
      0 18px 60px #34220430;
    overflow: hidden;
    outline: none;
    transform-origin: bottom right;
    animation: appear 0.18s ease-out;
    font-size: clamp(14px, 0.9rem, 16px);
  }
  .wide {
    width: min(44rem, calc(100vw - 2 * var(--offset)));
    height: calc(100dvh - 2 * var(--offset) - env(safe-area-inset-bottom));
  }
  @keyframes appear {
    from {
      opacity: 0;
      transform: translateY(10px) scale(0.98);
    }
  }
  @media (max-width: 600px) {
    .floating {
      --offset: 0.5rem;
      bottom: auto;
      top: calc(
        var(--view-top, 0px) + var(--offset) + env(safe-area-inset-top)
      );
      width: calc(100vw - 1rem);
      height: calc(
        var(--view-height, 100dvh) - 1rem - env(safe-area-inset-top) -
          env(safe-area-inset-bottom)
      );
    }
    .launcher {
      height: 3.25rem;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .floating {
      animation: none;
    }
    .launcher,
    .launcher:hover,
    .launcher:active {
      transition: none;
      transform: none;
    }
  }
</style>
