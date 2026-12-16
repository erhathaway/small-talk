<script lang="ts">
  // Keep the native file input over the whole target. Clicking, keyboard
  // selection and dropping a file all populate the same multipart field.
  import CloudUpload from "@lucide/svelte/icons/cloud-upload";
  import FileText from "@lucide/svelte/icons/file-text";
  import Info from "@lucide/svelte/icons/info";
  import X from "@lucide/svelte/icons/x";
  import { maxPdfBytes } from "../../../../../../../types/client";

  import type { PageData } from "./$types";

  let { name, fixtures }: { name: string; fixtures: PageData["fixtures"] } =
    $props();
  let sampleMode = $state(false);
  let selected = $state("");
  let dialog: HTMLDialogElement;
  let input = $state<HTMLInputElement>();
  let file = $state<File>();
  let dragging = $state(false);
  let sending = $state(false);
  const limit = maxPdfBytes / 1_000_000;

  // These checks provide immediate feedback. The server also verifies
  // the PDF header before saving anything or starting a paid workflow.
  let problem = $derived.by(() => {
    if (!file) return;
    if (!file.size) return "This file is empty. Choose another PDF.";
    if (file.size > maxPdfBytes) return "Choose a PDF up to " + limit + " MB.";
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf")
      return "Choose a PDF file.";
  });

  export function showModal() {
    sampleMode = false;
    selected = "";
    if (input) input.value = "";
    file = undefined;
    dragging = false;
    sending = false;
    dialog.showModal();
  }

  function size(bytes: number) {
    return bytes < 1_000_000
      ? Math.ceil(bytes / 1000) + " KB"
      : (bytes / 1_000_000).toFixed(2) + " MB";
  }
</script>

<dialog
  bind:this={dialog}
  closedby="any"
  aria-label="Upload PDF"
  aria-describedby="upload-client"
>
  <form
    class:sampleMode
    method="POST"
    enctype="multipart/form-data"
    action="?/upload"
    onsubmit={() => (sending = true)}
  >
    <header>
      <h2>Upload lab results</h2>
      <button
        type="button"
        class="icon"
        aria-label="Close"
        onclick={() => dialog.close()}
      >
        <X />
      </button>
    </header>
    <p id="upload-client">
      {#if sampleMode}
        Add a Labcorp sample to <strong>{name}</strong>. Some PDFs contain
        multiple cases.
      {:else}
        Check that every report in this PDF belongs to <strong>{name}</strong>.
      {/if}
    </p>

    <div class="source" role="group" aria-label="Report source">
      <button
        type="button"
        aria-pressed={!sampleMode}
        onclick={() => (sampleMode = false)}
      >
        Upload PDF
      </button>
      <button
        type="button"
        aria-pressed={sampleMode}
        onclick={() => (sampleMode = true)}
      >
        Labcorp sample
      </button>
    </div>

    <!-- A disabled field is left out of FormData. Switching sources keeps
         the draft selection without ever submitting both PDFs. -->
    <div
      role="radiogroup"
      class="samples"
      hidden={!sampleMode}
      aria-label="Labcorp samples"
    >
      {#each fixtures as fixture (fixture.id)}
        <label>
          <input
            type="radio"
            name="fixture"
            disabled={!sampleMode}
            value={fixture.id}
            bind:group={selected}
            required
          />
          <span>
            {fixture.name.replace(/\b(cbc|nmr|crp|a1c)\b/g, (word) =>
              word.toUpperCase(),
            )}
          </span>
          <small>{fixture.id}</small>
        </label>
      {/each}
    </div>
    <label
      hidden={sampleMode}
      class="picker"
      class:dragging
      class:invalid={!!problem}
    >
      <input
        bind:this={input}
        type="file"
        name="pdf"
        disabled={sampleMode}
        accept="application/pdf,.pdf"
        required
        aria-label={file ? "Change PDF" : "Choose a PDF"}
        aria-invalid={!!problem}
        aria-describedby="pdf-details"
        ondragenter={() => (dragging = true)}
        ondragleave={() => (dragging = false)}
        ondrop={() => (dragging = false)}
        onchange={(e) => (file = e.currentTarget.files?.[0])}
      />
      <span class="symbol">
        {#if file}<FileText />{:else}<CloudUpload />{/if}
      </span>
      <span id="pdf-details" aria-live="polite">
        {#if file}
          <strong>{file.name}</strong>
          <small>{size(file.size)} · <u>Change PDF</u></small>
        {:else}
          <strong>
            <u>Choose a PDF</u> <span class="hint">or drop it here</span>
          </strong>
          <small>Synthetic reports only · Up to {limit} MB</small>
        {/if}
      </span>
    </label>
    {#if !sampleMode && problem}<p role="alert">{problem}</p>{/if}

    <p class="cost">
      <Info /><span> AI Gateway charges apply. </span>
    </p>
    <footer>
      <button type="button" class="inline" onclick={() => dialog.close()}>
        Cancel
      </button>
      <button
        class="action"
        disabled={sending || (sampleMode ? !selected : !file || !!problem)}
      >
        {sending ? "Uploading…" : "Upload and process"}
      </button>
    </footer>
  </form>
</dialog>

<style>
  dialog {
    width: min(30rem, calc(100vw - 2rem));
    padding: 0;
    max-height: calc(100dvh - 2rem);
    font-size: 0.9rem;
    overflow-wrap: anywhere;
  }
  form {
    padding: clamp(1.15rem, 4vw, 1.65rem);
  }
  /* Only the sample list shrinks when the client name or notice wraps.
     Keep the heading and actions outside its scrolling area. */
  .sampleMode {
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - 2rem - 2px);
  }
  .sampleMode > :not(.samples) {
    flex-shrink: 0;
  }
  header,
  footer,
  .cost {
    display: flex;
    align-items: center;
    gap: 0.65rem;
  }
  header {
    justify-content: space-between;
  }
  h2 {
    font-size: 1.4rem;
    letter-spacing: -0.035em;
  }
  .icon {
    margin-right: -0.4rem;
    color: var(--muted);
  }
  p {
    margin: 0;
    line-height: 1.5;
  }
  #upload-client {
    margin: 0.45rem 1rem 1.25rem 0;
    color: var(--muted);
  }
  strong {
    font-weight: 610;
    color: var(--ink);
  }
  .source {
    display: flex;
    gap: 0.2rem;
    background: var(--canvas);
    padding: 0.22rem;
    border-radius: var(--radius);
    margin-bottom: 0.85rem;
  }
  .source button {
    flex: 1;
    padding: 0.55rem 0.2rem;
    border-radius: 0.42rem;
    font-size: 0.83rem;
    color: var(--muted);
    font-weight: 540;
  }
  .source [aria-pressed="true"] {
    background: var(--surface);
    color: var(--ink);
    font-weight: 620;
  }
  .samples {
    padding: 0;
    margin: 0;
    min-width: 0;
    border: 1px solid var(--line);
    border-radius: 0.75rem;
    overflow: auto;
    max-height: 12rem;
    min-height: 3rem;
    overscroll-behavior: contain;
    background: var(--surface);
  }
  .samples label {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.6rem 0.85rem;
    cursor: pointer;
    font-size: 0.84rem;
    text-transform: capitalize;
    font-weight: 520;
  }
  .samples label + label {
    border-top: 1px solid var(--canvas);
  }
  .samples label:hover {
    background: var(--paper);
  }
  .samples label:has(:checked) {
    background: var(--selected);
  }
  .samples input {
    width: 1rem;
    height: 1rem;
    margin: 0;
    flex: none;
    accent-color: var(--ink);
    cursor: pointer;
  }
  .samples small {
    margin: 0 0 0 auto;
    font-variant-numeric: tabular-nums;
    font-weight: 400;
    font-size: 0.74rem;
  }
  .picker[hidden],
  .samples[hidden] {
    display: none;
  }
  .picker {
    position: relative;
    display: grid;
    justify-items: center;
    text-align: center;
    padding: 1.55rem 0.9rem;
    gap: 0.85rem;
    background: var(--surface);
    border: 1.5px dashed var(--edge);
    border-radius: 0.8rem;
  }
  .picker input {
    position: absolute;
    inset: 0;
    height: 100%;
    opacity: 0;
    cursor: pointer;
    padding: 0;
  }
  .picker input::file-selector-button {
    cursor: pointer;
  }
  .picker:has(:focus-visible) {
    outline: 3px solid #785600;
    outline-offset: 3px;
  }
  .picker:hover,
  .dragging {
    border-color: #9e842c;
    background: #fffdf2;
  }
  .invalid {
    border-color: #953c29;
  }
  .symbol {
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--lemon);
    width: 3rem;
    height: 3rem;
    font-size: 1.2rem;
  }
  u {
    text-underline-offset: 0.18rem;
    text-decoration-color: var(--edge);
  }
  .hint {
    font-weight: 400;
    color: var(--muted);
  }
  small {
    display: block;
    margin-top: 0.38rem;
    color: var(--muted);
    font-size: 0.79rem;
  }
  [role="alert"] {
    margin-top: 0.6rem;
    font-size: 0.84rem;
  }
  .cost {
    align-items: flex-start;
    margin: 1rem 0 1.3rem;
    color: var(--muted);
    font-size: 0.8rem;
    gap: 0.45rem;
  }
  .cost :global(svg) {
    margin-top: 0.13rem;
  }
  footer {
    border-top: 1px solid var(--line);
    padding-top: 1.1rem;
    justify-content: flex-end;
    flex-wrap: wrap;
  }
  footer button {
    min-height: 44px;
  }
  .action:disabled {
    opacity: 1;
    background: #ece8e1;
    border-color: #ddd7cf;
    color: #746f67;
  }
  @media (max-height: 500px) {
    .sampleMode {
      padding: 0.75rem 1rem;
    }
    #upload-client,
    .cost {
      margin: 0.4rem 0;
    }
    .source {
      margin-bottom: 0.45rem;
    }
    footer {
      padding-top: 0.45rem;
    }
  }
  @media (max-width: 440px) {
    footer {
      gap: 0.3rem;
    }
    footer button {
      padding-inline: 0.65rem;
    }
    .action {
      flex: 1;
    }
    .hint {
      display: none;
    }
  }
</style>
