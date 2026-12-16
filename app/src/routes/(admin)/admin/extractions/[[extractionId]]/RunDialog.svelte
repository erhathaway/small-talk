<script lang="ts">
  import { enhance } from "$app/forms";
  import Plus from "@lucide/svelte/icons/plus";
  import X from "@lucide/svelte/icons/x";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  let message = $state("");
  let pages = $state<number | undefined>(4);
  let dialog: HTMLDialogElement;
  let source = $state("");
  let slots = $state("3");
  let submitting = $state(false);
  export function open(again = false) {
    // A cancelled form may have a higher request limit or a validation
    // error. Start fresh unless the developer chose a specific run.
    message = "";
    const previous = again ? data.selected : null;
    pages = previous?.pageConcurrency ?? 4;
    source = previous ? "again:" + previous.id : data.fixtures[0].id;
    slots = String(previous?.models.length ?? 3);
    dialog.showModal();
  }
</script>

<button class="action" onclick={() => open()}><Plus /> Run extraction</button>
<dialog bind:this={dialog} aria-labelledby="run-title">
  <div class="dialog-head">
    <h2 id="run-title">Run extraction</h2>
    <button class="icon" aria-label="Close" onclick={() => dialog.close()}>
      <X />
    </button>
  </div>
  <form
    method="POST"
    enctype="multipart/form-data"
    use:enhance={({ cancel }) => {
      if (submitting) {
        cancel();
        return;
      }
      message = "";
      submitting = true;
      return async ({ result, update }) => {
        try {
          if (result.type === "failure") {
            message =
              typeof result.data?.message === "string"
                ? result.data.message
                : "Check the PDF and extraction settings.";
            return;
          }
          if (result.type === "redirect") dialog.close();
          await update();
        } finally {
          submitting = false;
        }
      };
    }}
  >
    <label>
      Source
      <select name="source" bind:value={source} onchange={() => (message = "")}>
        {#if source.startsWith("again:")}<option value={source}>
            Same PDF · {data.selected?.name}
          </option>{/if}
        <option value="upload">Upload a synthetic PDF</option>
        <option value="all">
          Run all {data.fixtures.length} Labcorp fixtures
        </option>
        {#each data.fixtures as sample (sample.id)}
          <option value={sample.id}>{sample.id} · {sample.name}</option>
        {/each}
      </select>
    </label>
    {#if source === "upload"}<label>
        Synthetic PDF only · up to 4 MB<input
          name="pdf"
          type="file"
          accept=".pdf,application/pdf"
          required
        />
      </label>{/if}
    <details>
      <summary>Extraction settings</summary>
      <label>
        Readers per page
        <select name="slots" bind:value={slots}>
          <option value="3">Three · consensus</option><option value="1">
            One · draft
          </option>
        </select>
      </label>
      <div class="limits">
        <label>
          Pages per PDF at once<input
            type="number"
            min="1"
            max="16"
            name="pages"
            bind:value={pages}
            required
          />
        </label>
        {#if source === "all"}
          <label>
            PDFs at once<input
              type="number"
              min="1"
              max={data.fixtures.length}
              name="concurrency"
              value="4"
              required
            />
          </label>
        {:else}<input type="hidden" name="concurrency" value="1" />{/if}
      </div>
      <small>
        High reasoning · {data.models.slice(0, Number(slots)).join(", ")}<br
        />Image review · {data.visualModel}
      </small>
    </details>
    <small>
      Starts {source === "all" ? data.fixtures.length : 1} paid {source ===
      "all"
        ? "runs"
        : "run"} through AI Gateway. Only use synthetic reports.
    </small>
    {#if message}<div role="alert">{message}</div>{/if}
    <button class="action" disabled={submitting}>
      {submitting
        ? "Starting…"
        : source === "all"
          ? "Run all fixtures"
          : "Start extraction"}
    </button>
  </form>
</dialog>

<style>
  dialog {
    width: min(30rem, 94vw);
  }
  form,
  details[open] {
    display: grid;
    gap: 1rem;
  }
  select {
    border: 1px solid var(--line);
    background: white;
    padding: 0.7rem;
    font: inherit;
    color: inherit;
    max-width: 100%;
    border-radius: var(--radius);
    min-width: 0;
    width: 100%;
  }
  label,
  form {
    min-width: 0;
    grid-template-columns: minmax(0, 1fr);
  }
  input {
    min-width: 0;
  }
  summary {
    cursor: pointer;
    font-weight: 550;
  }
  details[open] > :global(*) {
    margin-bottom: 0.7rem;
  }
  .limits {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
  }
  small {
    color: var(--muted);
    overflow-wrap: anywhere;
  }
</style>
