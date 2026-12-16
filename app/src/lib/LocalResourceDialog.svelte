<script lang="ts">
  import Copy from "@lucide/svelte/icons/copy";
  import Check from "@lucide/svelte/icons/check";
  import X from "@lucide/svelte/icons/x";

  type Field = { label: string; value: string };
  let dialog: HTMLDialogElement;
  let name = $state("");
  let fields = $state<Field[]>([]);
  let copied = $state("");
  let failed = $state(false);

  export function show(title: string, values: Field[]) {
    name = title;
    fields = values;
    copied = "";
    failed = false;
    dialog.showModal();
  }

  async function copy(field: Field) {
    copied = "";
    failed = false;
    try {
      await navigator.clipboard.writeText(field.value);
      copied = field.label;
    } catch {
      failed = true;
    }
  }
</script>

<dialog bind:this={dialog} closedby="any" aria-labelledby="resource-title">
  <div class="dialog-head">
    <h2 id="resource-title">{name}</h2>
    <button class="icon" aria-label="Close" onclick={() => dialog.close()}>
      <X />
    </button>
  </div>
  <p>
    {name === "Storage"
      ? "Uploaded PDFs and extraction files are saved locally."
      : "Connect to this checkout’s PostgreSQL database through its private Unix socket."}
  </p>
  {#each fields as field (field.label)}
    <section>
      <div class="row">
        <h3>{field.label}</h3>
        <button
          class="inline"
          aria-label={"Copy " + field.label}
          onclick={() => copy(field)}
        >
          {#if copied === field.label}<Check /> Copied{:else}<Copy /> Copy{/if}
        </button>
      </div>
      <code>{field.value}</code>
    </section>
  {/each}
  <div aria-live="polite">
    {#if failed}Select the text and copy it manually.{:else if copied}<span
        class="confirmed"
      >
        {copied} copied.
      </span>{/if}
  </div>
</dialog>

<style>
  .dialog-head {
    margin: 0;
  }
  p,
  [aria-live] {
    font-size: 0.85rem;
    color: var(--muted);
  }
  p {
    margin: 0.45rem 0 1rem;
  }
  section + section {
    margin-top: 0.85rem;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 0.25rem;
  }
  h3 {
    font-size: 0.84rem;
    font-weight: 600;
  }
  .inline {
    font-size: 0.78rem;
    font-weight: 550;
    gap: 0.35rem;
  }
  code {
    display: block;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 0.8rem;
    font-size: 0.8rem;
    line-height: 1.55;
    overflow-wrap: anywhere;
    user-select: all;
  }
  .confirmed {
    position: absolute;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
    overflow: hidden;
  }
</style>
