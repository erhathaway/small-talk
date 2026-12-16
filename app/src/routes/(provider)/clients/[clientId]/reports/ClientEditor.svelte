<script lang="ts">
  // Custom fields are ordinary name/value pairs. New rows stay local until
  // Save. Both Escape and Cancel discard the draft and any typed confirmation.
  import { page } from "$app/state";
  import type { PageData } from "./$types";
  let { client, version }: { client: PageData["client"]; version?: string } =
    $props();
  let edit: HTMLDialogElement;
  let remove: HTMLDialogElement;
  let revision = $state(0);
  let extra = $state(0);
</script>

<button class="inline" onclick={() => edit.showModal()}>Edit client</button>
<dialog
  onclose={() => {
    revision++;
    extra = 0;
  }}
  bind:this={edit}
  aria-label="Edit client"
>
  <div class="dialog-head">
    <h2>Client details</h2>
    <button class="inline" onclick={() => edit.close()}>Cancel</button>
  </div>
  <!-- Rebuild the form from the saved profile after cancellation. Native
       reset can clear fields populated during client-side navigation. -->
  {#key revision}
    <form method="POST" action="?/edit">
      <input
        type="hidden"
        name="tab"
        value={page.url.searchParams.get("tab") ?? ""}
      />
      {#if version}<input type="hidden" name="version" value={version} />{/if}
      <label>
        Display name<input name="name" value={client.name} maxlength="120" />
      </label>
      <div class="pair">
        <label>
          Date of birth<input
            type="date"
            name="birthDate"
            value={client.context.birthDate}
          />
        </label>
        <label>
          Sex as reported<input
            name="sex"
            value={client.context.sex}
            maxlength="80"
          />
        </label>
      </div>
      <label>
        Provider notes<textarea
          name="notes"
          rows="4"
          maxlength="5000"
          value={client.context.notes}
          placeholder="Goals, symptoms, medications, supplements or dietary history"
        ></textarea>
      </label>
      {#each [...client.context.fields, ...Array(extra)] as field, i (i)}
        <div class="pair">
          <label>
            Field name<input
              name="label"
              maxlength="100"
              value={field?.label}
            />
          </label>
          <label>
            Value<input name="value" maxlength="1000" value={field?.value} />
          </label>
        </div>
      {/each}
      {#if client.context.fields.length + extra < 40}<button
          class="inline"
          type="button"
          onclick={() => extra++}
        >
          + Add field
        </button>{/if}
      {#if client.context.fields.length}<small>
          Clear both entries to remove a field.
        </small>{/if}
      <div class="dialog-head">
        <button
          type="button"
          class="inline danger"
          onclick={() => {
            edit.close();
            remove.showModal();
          }}
        >
          Delete client
        </button><button class="action">Save changes</button>
      </div>
    </form>
  {/key}
</dialog>
<dialog
  onclose={() => remove.querySelector("form")?.reset()}
  bind:this={remove}
  aria-label="Delete client"
>
  <h2>Delete {client.name || "this client"}?</h2>
  <p>Client ID {client.id.slice(0, 8)}</p>
  <p>
    This permanently removes the client, notes, PDFs, results, versions and
    correction history.
  </p>
  <form method="POST" action="?/deleteClient">
    <label>
      Type DELETE to confirm<input
        required
        pattern="DELETE"
        name="confirm"
        autocomplete="off"
      />
    </label>
    <div class="dialog-head">
      <button class="inline" type="button" onclick={() => remove.close()}>
        Cancel
      </button><button class="action danger">Delete client</button>
    </div>
  </form>
</dialog>

<style>
  form {
    display: grid;
    gap: 1rem;
    font-size: 0.88rem;
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.7rem;
  }
  label {
    min-width: 0;
  }
  .danger {
    color: #962f1b;
  }
</style>
