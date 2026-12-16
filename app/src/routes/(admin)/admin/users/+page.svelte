<script lang="ts">
  import { pendingRequest } from "../../../../../../types/auth";
  import { enhance } from "$app/forms";
  import UserPlus from "@lucide/svelte/icons/user-plus";
  import Mail from "@lucide/svelte/icons/mail";
  import Eye from "@lucide/svelte/icons/eye";
  import EyeOff from "@lucide/svelte/icons/eye-off";
  import Copy from "@lucide/svelte/icons/copy";
  import Check from "@lucide/svelte/icons/check";
  import Users from "./Users.svelte";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();
  let mode = $state<"invite" | "create">("invite");
  let busy = $state(false);
  let address = $state("");
  let password = $state("");
  let visible = $state(false);
  let copied = $state("");
  let copyFailed = $state(false);
  let feedback = $state(true);
  let dismissed = $state.raw<PageProps["form"]>();
  let confirmation: HTMLDialogElement;
  let details = $state("");
  let creating = $derived(mode === "create");
  // The conflict response identifies the current request. This page may
  // have been open since before another admin issued the invitation.
  let pending = $derived.by(() => {
    if (!feedback || !form || !("pending" in form)) return;
    const request = pendingRequest.safeParse(form.pending).data;
    if (
      request &&
      request.email === address.trim().toLowerCase() &&
      (creating || request.createdByAdmin)
    )
      return request;
  });
  let link = $derived(creating ? data.loginUrl : data.registrationUrl);

  function select(next: typeof mode) {
    if (next === mode) return;
    mode = next;
    password = copied = "";
    visible = feedback = copyFailed = false;
  }

  async function copy(key: string, value: string) {
    copyFailed = false;
    try {
      await navigator.clipboard.writeText(value);
      copied = key;
    } catch {
      copyFailed = true;
    }
  }
</script>

<svelte:head><title>Users · Small Talk</title></svelte:head>
<h1>Users</h1>
<p class="intro">
  Invite providers or create an account and share the login details directly.
</p>
<div class="switch" role="group" aria-label="Add a user">
  <button
    disabled={busy}
    aria-pressed={!creating}
    onclick={() => select("invite")}
  >
    <Mail />Invite by email
  </button>
  <button
    disabled={busy}
    aria-pressed={creating}
    onclick={() => select("create")}
  >
    <UserPlus />Create account
  </button>
</div>
{#if data.development}
  <p class="notice">
    Preview only. Set <code>DEV_AUTH_BYPASS=false</code> in
    <code>.env.local</code>, restart Vite and sign in as the local admin to
    manage users.
  </p>
{:else if data.local}
  <p class="notice">Local accounts work only in this checkout.</p>
{/if}
<form
  method="POST"
  use:enhance={({ cancel, formData }) => {
    if (busy || data.development) return cancel();
    busy = true;
    feedback = false;
    visible = false;
    copied = "";
    copyFailed = false;
    return async ({ result, update }) => {
      try {
        // Use the submitted value only in this browser. The action returns
        // the normalized email and never echoes the password into page data.
        if (result.type === "success" && result.data?.outcome === "created") {
          details = [
            data.loginUrl,
            "Email: " + result.data.email,
            "Password: " + formData.get("password"),
          ].join("\n");
          confirmation.showModal();
        }
        password = "";
        if (result.type === "success") address = "";
        await update();
        feedback = true;
      } finally {
        busy = false;
      }
    };
  }}
>
  <input type="hidden" name="mode" value={mode} />
  <fieldset disabled={busy || data.development}>
    <label for="provider-email">Provider email</label>
    <input
      type="email"
      name="email"
      id="provider-email"
      bind:value={address}
      autocomplete={creating ? "username" : "off"}
      required
      placeholder="provider@example.com"
    />
    {#if creating}
      <label for="password">Password</label>
      <div class="password">
        <input
          id="password"
          name="password"
          type={visible ? "text" : "password"}
          autocomplete="new-password"
          minlength="8"
          maxlength="128"
          placeholder="At least 8 characters"
          bind:value={password}
          oninput={() => (copied = "")}
          required
        />
        <button
          class="icon"
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          onclick={() => (visible = !visible)}
        >
          {#if visible}<EyeOff />{:else}<Eye />{/if}
        </button>
        <button
          class="icon"
          type="button"
          disabled={!password}
          aria-label="Copy password"
          onclick={() => copy("password", password)}
        >
          {#if copied === "password"}<Check />{:else}<Copy />{/if}
        </button>
      </div>
    {/if}
    <h2>Permissions</h2>
    <div class="permissions">
      <label>
        <input name="role" type="radio" value="provider" checked /><span>
          Provider<small>Manage clients and review lab results.</small>
        </span>
      </label>
      <label>
        <input name="role" type="radio" value="admin" /><span>
          Provider + Admin<small>
            Also manage users and access admin tools.
          </small>
        </span>
      </label>
    </div>
    {#if pending?.requestId}
      <label class="convert">
        <input
          type="checkbox"
          name="convert"
          value={pending.requestId}
          required
        />Replace this pending request with the selected method and permissions.
      </label>
    {/if}
    <div class="submit">
      <small>
        {creating
          ? "No password reset required."
          : "Share the registration link. No email is sent."}
      </small>
      <button class="action">
        <UserPlus />{busy
          ? "Saving…"
          : creating
            ? "Create account"
            : "Approve email"}
      </button>
    </div>
  </fieldset>
  <div role="status">
    {#if form && form.outcome !== "warning" && (feedback || form.outcome === "managed" || form.outcome === "confirmed")}<p
        class="feedback"
        class:invalid={!form.outcome}
      >
        {form.message}
      </p>{/if}
  </div>
  {#if !data.development}
    <div class="share">
      <a href={link} target="_blank" rel="noreferrer">{link}</a>
      <button type="button" class="inline" onclick={() => copy("link", link)}>
        {#if copied === "link"}<Check />Copied{:else}<Copy />Copy link{/if}
      </button>
    </div>
    {#if copyFailed}<small role="alert">
        Select the text and copy it manually.
      </small>{/if}
  {/if}
</form>

<dialog
  bind:this={confirmation}
  closedby="any"
  aria-labelledby="created"
  onclose={() => {
    details = copied = "";
    copyFailed = false;
  }}
>
  <h2 id="created">Account created</h2>
  <p>
    Share these details privately. The password won’t be shown again after you
    close this dialog.
  </p>
  <pre>{details}</pre>
  {#if copyFailed}<p role="alert">
      Select and copy the login details manually.
    </p>{/if}
  <div class="submit">
    <button class="inline" onclick={() => confirmation.close()}>Done</button>
    <button class="action" onclick={() => copy("details", details)}>
      {#if copied === "details"}<Check />Copied{:else}<Copy />Copy login details{/if}
    </button>
  </div>
</dialog>

{#if form?.outcome === "warning" && dismissed !== form}
  <aside class="warning" role="alert">
    {form.message}
    <button type="button" class="inline" onclick={() => (dismissed = form)}>
      Dismiss
    </button>
  </aside>
{/if}
<Users users={data.users} canManage={!data.development} />

<style>
  .intro,
  .notice,
  small,
  .share,
  dialog p {
    color: var(--muted);
    font-size: 0.86rem;
  }
  .switch,
  .switch button,
  .share,
  .submit,
  .permissions,
  .permissions label,
  .convert,
  .password {
    display: flex;
    align-items: center;
    gap: 0.65rem;
  }
  .switch {
    padding: 0.24rem;
    gap: 0.2rem;
    background: var(--canvas);
    border-radius: 0.72rem;
    width: fit-content;
    margin-bottom: 1rem;
  }
  .switch button {
    font-weight: 550;
    font-size: 0.87rem;
    padding: 0.55rem 0.8rem;
    border-radius: 0.52rem;
    gap: 0.4rem;
    color: var(--muted);
  }
  .switch [aria-pressed="true"] {
    background: white;
    color: var(--ink);
  }
  .notice {
    background: var(--selected);
    padding: 0.8rem 1rem;
    border-radius: var(--radius);
    overflow-wrap: anywhere;
  }
  form {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 0.9rem;
    padding: 1.25rem;
  }
  fieldset {
    padding: 0;
    margin: 0;
    border: none;
    min-width: 0;
  }
  label,
  fieldset h2 {
    font-size: 0.9rem;
    font-weight: 600;
    letter-spacing: normal;
  }
  label[for],
  fieldset h2 {
    margin: 1rem 0 0.42rem;
  }
  label:first-child {
    margin-top: 0;
  }
  .password {
    position: relative;
    gap: 0.15rem;
    justify-content: flex-end;
  }
  .password input {
    padding-right: 5.2rem;
  }
  .password button {
    position: absolute;
    right: 0.45rem;
  }
  .password button:first-of-type {
    right: 2.65rem;
  }
  input[type="radio"],
  input[type="checkbox"] {
    accent-color: var(--ink);
    width: auto;
    margin: 0.22rem 0;
  }
  .permissions {
    align-items: stretch;
  }
  .permissions label {
    cursor: pointer;
    flex: 1;
    align-items: flex-start;
    padding: 0.84rem;
    border: 1px solid var(--line);
    border-radius: 0.65rem;
  }
  .permissions label:has(:checked) {
    background: var(--selected);
    border-color: var(--gold);
  }
  small {
    display: block;
    font-weight: 400;
    font-size: 0.8rem;
    margin-top: 0.2rem;
  }
  .convert {
    margin-top: 0.85rem;
    font-weight: 500;
  }
  .submit,
  .share {
    justify-content: space-between;
    margin-top: 1.1rem;
    flex-wrap: wrap;
  }
  .action {
    font-size: 0.88rem;
    font-weight: 600;
    white-space: nowrap;
  }
  button:disabled {
    opacity: 0.6;
  }
  .share {
    border-top: 1px solid var(--line);
    padding-top: 0.75rem;
    overflow-wrap: anywhere;
  }
  .share button {
    color: var(--ink);
    font-weight: 530;
  }
  .warning {
    position: fixed;
    z-index: 5;
    inset: auto 1rem 1rem auto;
    display: flex;
    align-items: center;
    gap: 1rem;
    width: min(30rem, calc(100vw - 2rem));
    padding: 1rem;
    color: var(--ink);
    background: var(--lemon);
    border: 1px solid var(--edge);
    border-radius: var(--radius);
  }
  .feedback {
    font-size: 0.86rem;
    overflow-wrap: anywhere;
  }
  .invalid {
    color: #953c29;
  }
  pre {
    background: white;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 0.9rem;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: 0.82rem;
    line-height: 1.65;
    user-select: all;
  }
  @media (max-width: 600px) {
    .permissions {
      flex-direction: column;
    }
    .switch button {
      padding: 0.55rem;
      font-size: 0.8rem;
    }
    form {
      padding: 1rem;
    }
    .submit .action {
      flex: 1;
    }
  }
</style>
