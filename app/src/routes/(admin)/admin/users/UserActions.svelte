<script lang="ts">
  import { enhance } from "$app/forms";
  import Ellipsis from "@lucide/svelte/icons/ellipsis";
  import Shield from "@lucide/svelte/icons/shield";
  import KeyRound from "@lucide/svelte/icons/key-round";
  import LogOut from "@lucide/svelte/icons/log-out";
  import Trash from "@lucide/svelte/icons/trash-2";
  import type { PageData } from "./$types";

  let { item }: { item: PageData["users"][number] } = $props();
  const actions = {
    confirm: "Verify access",
    recover: "Restore provider access",
    promote: "Make admin",
    demote: "Remove admin access",
    password: "Set password",
    sessions: "Revoke sessions",
    delete: "Delete user",
    revoke: "Revoke invitation",
  };
  let mode = $state<keyof typeof actions>();
  let modal: HTMLDialogElement;
  let busy = $state(false);
  let problem = $state("");
  let verify = $derived(
    item.hasCredential &&
      item.requestId &&
      (!item.registered || item.requestedAdmin),
  );
</script>

<button
  class="icon"
  aria-label={"Manage " + item.email}
  onclick={() => modal.showModal()}
>
  <Ellipsis />
</button>
<dialog
  bind:this={modal}
  closedby={busy ? "none" : "any"}
  aria-labelledby={"title-" + (item.directoryId ?? item.requestId)}
  onclose={() => {
    mode = undefined;
    problem = "";
  }}
>
  <h2 id={"title-" + (item.directoryId ?? item.requestId)}>
    {mode ? actions[mode] : "Manage user"}
  </h2>
  <p class="email">{item.email}</p>
  {#if !mode}
    <div class="options">
      {#if item.requestId && !item.registered}
        <button class="danger" onclick={() => (mode = "revoke")}>
          <Trash />Revoke invitation
        </button>
      {/if}
      {#if item.directoryId}
        {#if verify}
          <button onclick={() => (mode = "confirm")}>
            <Shield />Verify access
          </button>
        {:else if item.registered}
          <button onclick={() => (mode = item.admin ? "demote" : "promote")}>
            <Shield />{item.admin ? actions.demote : actions.promote}
          </button>
        {/if}
        {#if item.registered}
          <button onclick={() => (mode = "password")}>
            <KeyRound />Set password
          </button>
          <button onclick={() => (mode = "sessions")}>
            <LogOut />Revoke sessions
          </button>
          {#if item.deletionProtected}
            <p>This account is protected from deletion.</p>
          {:else}
            <button class="danger" onclick={() => (mode = "delete")}>
              <Trash />Delete user
            </button>
          {/if}
        {:else if !item.hasCredential}
          <p>Provider access requires an email and password login.</p>
        {:else if !verify}
          <p>
            This login has no provider profile. Verify its owner to issue a new
            provider approval.
          </p>
          <button onclick={() => (mode = "recover")}>
            <Shield />Restore provider access
          </button>
        {/if}
      {/if}
    </div>
    <footer>
      <button class="inline" onclick={() => modal.close()}>Close</button>
    </footer>
  {:else}
    <form
      method="POST"
      use:enhance={({ cancel }) => {
        if (busy) return cancel();
        busy = true;
        problem = "";
        return async ({ result, update }) => {
          try {
            if (result.type === "failure") {
              problem =
                typeof result.data?.message === "string"
                  ? result.data.message
                  : "Check the account and try again.";
              return;
            }
            modal.close();
            await update();
          } finally {
            busy = false;
          }
        };
      }}
    >
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="email" value={item.email} />
      <input type="hidden" name="id" value={item.directoryId ?? ""} />
      <input type="hidden" name="requestId" value={item.requestId ?? ""} />
      {#if mode === "confirm" || mode === "recover"}
        <input
          type="hidden"
          name="role"
          value={item.requestedAdmin ? "admin" : "provider"}
        />
        <p>
          Independently check that the intended person controls this account
          before granting {item.requestedAdmin
            ? "Provider + Admin"
            : "Provider"} access.
        </p>
        <code>{item.directoryId}</code>
        <label class="check">
          <input type="checkbox" name="verified" value="yes" required /> I verified
          this account.
        </label>
      {:else if mode === "password"}
        <p>
          Share the new password privately. This signs the user out on all
          devices.
        </p>
        <label>
          New password<input
            name="password"
            type="password"
            autocomplete="new-password"
            required
            minlength="8"
            maxlength="128"
            placeholder="At least 8 characters"
          />
        </label>
      {:else if mode === "delete"}
        <p>
          Permanently delete this login, all clients, reports, PDFs and
          corrections. This cannot be undone.
        </p>
        <label>
          Type DELETE to confirm<input
            name="confirm"
            autocomplete="off"
            required
            pattern="DELETE"
          />
        </label>
      {:else if mode === "sessions"}
        <p>Sign this user out on all devices. Their password stays the same.</p>
      {:else if mode === "revoke"}
        <p>
          Cancel this pending request. Any existing login remains without
          provider access.
        </p>
      {:else if mode === "promote"}
        <p>
          Give this provider access to user management and administrative tools.
          Their client list stays the same.
        </p>
      {:else}
        <p>
          This user keeps their clients and reports as a provider. Only Small
          Talk permissions change.
        </p>
      {/if}
      {#if problem}<p role="alert">{problem}</p>{/if}
      <footer>
        <button
          type="button"
          disabled={busy}
          class="inline"
          onclick={() => modal.close()}
        >
          Cancel
        </button>
        <button
          class="action"
          class:destructive={mode === "delete" || mode === "revoke"}
          disabled={busy}
        >
          {busy ? "Saving…" : actions[mode]}
        </button>
      </footer>
    </form>
  {/if}
</dialog>

<style>
  dialog {
    text-align: left;
    overflow-wrap: anywhere;
    font-size: 0.95rem;
    width: min(26rem, 92vw);
  }
  h2 {
    margin: 0;
    font-size: 1.25rem;
  }
  .email {
    margin: 0.35rem 0 1.1rem;
    color: var(--muted);
  }
  .options {
    display: grid;
    gap: 0.2rem;
    border-block: 1px solid var(--edge);
    padding-block: 0.45rem;
  }
  .options button {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    padding: 0.7rem 0.5rem;
    border-radius: var(--radius);
  }
  .options button:hover {
    background: var(--canvas);
  }
  footer {
    display: flex;
    justify-content: flex-end;
    gap: 0.65rem;
    margin-top: 1.25rem;
  }
  label {
    display: grid;
    gap: 0.45rem;
    margin-top: 1rem;
    font-size: 0.9rem;
  }
  .check {
    display: flex;
    align-items: center;
  }
  .check input {
    width: auto;
  }
  .danger,
  [role="alert"] {
    color: #9b3528;
  }
  .destructive {
    background: #90342b;
    border-color: #90342b;
    color: white;
  }
  .destructive:hover {
    background: #712820;
  }
</style>
