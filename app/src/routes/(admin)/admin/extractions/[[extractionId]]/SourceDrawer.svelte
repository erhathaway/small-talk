<script lang="ts">
  /**
   * The workflow rendered this page while reading the PDF. Reusing that
   * image means the highlight and the printed text share the same scale
   * and rotation, even when the browser zooms in on a narrow column.
   */
  import { tick } from "svelte";
  import X from "@lucide/svelte/icons/x";
  import Plus from "@lucide/svelte/icons/plus";
  import Minus from "@lucide/svelte/icons/minus";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import { approximateRow } from "../../../../../lib/source-row";
  import type { locations } from "../../../../../lib/server/extraction-results";

  let {
    source,
    name,
    label,
    value,
    citations,
    dismiss,
  }: {
    source: string;
    name: string;
    label: string;
    value: string;
    citations: ReturnType<typeof locations>;
    dismiss: () => void;
  } = $props();
  function imageState() {
    let status = $state({ failed: false, loaded: false });
    return status;
  }
  let current = $state(0);
  let citation = $derived(citations[current]);
  let path = $derived(source + "?name=pages/" + citation.page + "/");
  let zoom = $state(100);
  let viewport = $state<HTMLDivElement>();
  let dialog: HTMLDialogElement;

  // Avoid downloading the text index for a precise box. Older runs may
  // have only the page number, which is still useful on its own.
  async function locate(item: (typeof citations)[number], directory: string) {
    if (item.bounds) return { ...item.bounds, center: 0.5 };
    if (item.fragment === undefined) return;
    try {
      const response = await fetch(directory + "index.json");
      if (response.ok)
        return approximateRow(await response.json(), item.page, item.fragment);
    } catch {
      // A missing index must leave the page and original PDF accessible.
    }
  }
  let location = $derived(locate(citation, path));

  async function center() {
    await tick();
    const mark = viewport?.querySelector(".mark span");
    if (mark) mark.scrollIntoView({ block: "center", inline: "center" });
    else viewport?.scrollTo(0, 0);
  }
  function resize(amount: number) {
    zoom += amount;
    void center();
  }
</script>

<dialog
  class="source-panel"
  bind:this={dialog}
  {@attach (node) => node.showModal()}
  closedby="any"
  onclose={dismiss}
  aria-labelledby="source-title"
>
  <header>
    <div>
      <small>PDF source · Page {citation.page}</small>
      <h2 id="source-title">{name}</h2>
      {#if label !== "Biomarker"}<div>
          {label} · <strong>{value}</strong>
        </div>{/if}
    </div>
    <button aria-label="Close source" onclick={() => dialog.close()}>
      <X />
    </button>
  </header>
  <div class="tools">
    <a
      href={source + "#page=" + citation.page}
      target="_blank"
      rel="noreferrer"
    >
      Open PDF <ExternalLink />
    </a>
    {#if citations.length > 1}
      <select aria-label="Citation" bind:value={current}>
        {#each citations as item, i (i)}
          <option value={i}>Source {i + 1} · p. {item.page}</option>
        {/each}
      </select>
    {/if}
    <div class="zoom">
      <button
        aria-label="Zoom out"
        disabled={zoom <= 50}
        onclick={() => resize(-25)}
      >
        <Minus />
      </button>
      {zoom}%
      <button
        aria-label="Zoom in"
        disabled={zoom >= 300}
        onclick={() => resize(25)}
      >
        <Plus />
      </button>
    </div>
  </div>
  {#key citation}
    {@const state = imageState()}
    <!-- Keyboard users need to focus the page to scroll at higher zoom. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="viewport"
      bind:this={viewport}
      tabindex="0"
      role="region"
      aria-label="PDF page"
    >
      {#if state.failed}
        <p>
          Page preview unavailable. Open the original PDF to see page {citation.page}.
        </p>
      {:else}
        {#if !state.loaded}<p>Loading page…</p>{/if}
        <div
          class="sheet"
          style:width={zoom + "%"}
          style:min-width={zoom * 7 + "px"}
        >
          <img
            src={path + "image.png"}
            alt={"Original report, page " + citation.page}
            onload={() => {
              state.loaded = true;
              void center();
            }}
            onerror={() => (state.failed = true)}
          />
          {#await location then box}
            {#if box && state.loaded}
              <div
                class={["mark", { row: !citation.bounds }]}
                {@attach () => {
                  void center();
                }}
                style:left={box.x * 100 + "%"}
                style:top={box.y * 100 + "%"}
                style:width={box.width * 100 + "%"}
                style:height={box.height * 100 + "%"}
              >
                <span style:left={box.center * 100 + "%"}></span>
              </div>
            {/if}
          {/await}
        </div>
      {/if}
    </div>
    <footer aria-live="polite">
      {#if !state.failed}
        {#await location}Locating source…
        {:then box}
          {#if box}<span class={{ row: !citation.bounds }}
            ></span>{citation.bounds
              ? "Cited area"
              : "Approximate row · exact position unavailable"}
          {:else}Page only · no reliable position available{/if}
        {/await}
      {/if}
    </footer>
  {/key}
</dialog>

<style>
  :global(body:has(dialog.source-panel[open])) {
    overflow: hidden;
  }
  dialog {
    margin: 0 0 0 auto;
    width: min(50rem, 100vw);
    max-width: 100vw;
    height: 100dvh;
    max-height: 100dvh;
    padding: 0;
    border: none;
    border-left: 1px solid var(--line);
    border-radius: 0;
    background: var(--surface);
    box-shadow: -6px 0 28px #21160420;
    font-size: 0.88rem;
  }
  dialog[open] {
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr) auto;
    animation: slide 0.22s ease-out;
  }
  @keyframes slide {
    from {
      transform: translateX(100%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    dialog[open] {
      animation: none;
    }
  }
  header,
  .tools,
  .zoom,
  footer,
  a,
  button {
    display: flex;
    align-items: center;
    gap: 0.55rem;
  }
  header {
    padding: 1rem 1.25rem;
    justify-content: space-between;
    align-items: flex-start;
    overflow-wrap: anywhere;
    max-height: 28vh;
    overflow: auto;
  }
  small,
  footer {
    color: var(--muted);
    font-size: 0.8rem;
  }
  h2 {
    font-size: 1.25rem;
    margin: 0.22rem 0;
  }
  button {
    justify-content: center;
    flex: none;
    width: 2rem;
    height: 2rem;
    border-radius: 0.45rem;
  }
  button:hover:enabled {
    background: var(--lemon);
  }
  button:disabled {
    opacity: 0.35;
  }
  .tools,
  footer {
    padding: 0.45rem 1rem;
    border-block: 1px solid var(--line);
    flex-wrap: wrap;
    font-size: 0.8rem;
  }
  .zoom {
    margin-left: auto;
    font-variant-numeric: tabular-nums;
  }
  .viewport {
    overflow: auto;
    overscroll-behavior: contain;
    background: var(--canvas);
    padding: 1rem;
  }
  .sheet {
    position: relative;
    margin: auto;
    box-shadow: 0 1px 5px #36270629;
  }
  img {
    display: block;
    width: 100%;
  }
  .mark,
  footer span {
    background: #ffda375c;
    outline: 2px solid #ae6200;
    border-radius: 2px;
  }
  .mark {
    position: absolute;
    outline-offset: 2px;
    pointer-events: none;
  }
  .mark span {
    position: absolute;
    height: 100%;
    width: 1px;
  }
  .row {
    outline-style: dashed;
    outline-width: 1px;
    border-radius: 0;
  }
  footer {
    min-height: 2.8rem;
  }
  footer span {
    width: 0.9rem;
    height: 0.65rem;
  }
</style>
