<script lang="ts">
  import { enhance } from "$app/forms";
  import UserPlus from "@lucide/svelte/icons/user-plus";
  import Copy from "@lucide/svelte/icons/copy";
  import Check from "@lucide/svelte/icons/check";
  import Link from "@lucide/svelte/icons/link";
  import { onDestroy } from "svelte";
  import History from "./InvitationHistory.svelte";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();
  let busy = $state(false);
  let copyStatus = $state<"idle" | "copied" | "failed">("idle");
  let reset: ReturnType<typeof setTimeout>;
  onDestroy(() => clearTimeout(reset));

  async function copyLink(url: string) {
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(url);
      copyStatus = "copied";
      reset = setTimeout(() => (copyStatus = "idle"), 2500);
    } catch {
      copyStatus = "failed";
    }
  }
</script>

<svelte:head><title>Provider invitations · Small Talk</title></svelte:head>
<h1>Provider invitations</h1>
<p class="intro">
  Approve an address and share the link directly. No email is sent.
</p>

<form
  method="POST"
  use:enhance={({ cancel }) => {
    if (busy) {
      cancel();
      return;
    }
    busy = true;
    return async ({ update }) => {
      try {
        await update();
      } finally {
        busy = false;
      }
    };
  }}
>
  <label for="provider-email">Provider email</label>
  <div class="entry">
    <input
      type="email"
      id="provider-email"
      name="email"
      autocomplete="off"
      readonly={busy}
      required
      placeholder="provider@example.com"
      aria-describedby="feedback"
    />
    <button class="action" disabled={busy}>
      <UserPlus />{busy ? "Approving…" : "Approve email"}
    </button>
  </div>
  <div id="feedback" role="status">
    {#if form && !busy}<div class={["feedback", { invalid: !form.outcome }]}>
        {#if form.outcome === "approved"}<Check />{/if}{form.message}
      </div>{/if}
  </div>
  <div class="share">
    {#if data.registrationUrl}
      {@const url = data.registrationUrl}
      <Link />
      <a href={url} target="_blank" rel="noreferrer">{url}</a>
      <button
        type="button"
        class="inline"
        onclick={() => copyLink(url)}
        aria-live="polite"
      >
        {#if copyStatus === "copied"}<Check />Copied{:else}<Copy />Copy link{/if}
      </button>
    {:else}
      Local approvals stay on this computer. Use the hosted Users page to invite
      a provider.
    {/if}
  </div>
  {#if copyStatus === "failed"}<small role="alert">
      Select the registration link and copy it manually.
    </small>{/if}
</form>
{#key data.invitations.length}
  <History invitations={data.invitations} />
{/key}

<style>
  h1 {
    font: 400 2.15rem/1.2 var(--display);
    text-transform: uppercase;
    letter-spacing: 0.01em;
  }
  p.intro {
    margin: 0.55rem 0 1.5rem;
    color: var(--muted);
    font-size: 0.94rem;
    max-width: 36rem;
    text-wrap: pretty;
  }
  form {
    background: var(--surface);
    padding: 1.25rem 1.3rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: calc(var(--radius) * 1.45);
  }
  label {
    font-weight: 620;
    font-size: 0.93rem;
  }
  .entry,
  .share,
  .feedback {
    display: flex;
    align-items: center;
    gap: 0.65rem;
  }
  .entry {
    margin-top: 0.55rem;
    align-items: stretch;
  }
  .entry input {
    min-width: 0;
  }
  .action {
    white-space: nowrap;
    font-size: 0.92rem;
    font-weight: 620;
  }
  .action:disabled {
    opacity: 0.65;
  }
  .share {
    border-top: 1px solid var(--line);
    margin-top: 1.1rem;
    padding-top: 0.65rem;
    color: var(--muted);
    font-size: 0.82rem;
  }
  .share a {
    overflow-wrap: anywhere;
    text-decoration: none;
  }
  .share a:hover {
    text-decoration: underline;
  }
  .share button {
    margin-left: auto;
    white-space: nowrap;
    color: var(--ink);
    font-weight: 560;
  }
  .feedback {
    margin-top: 0.75rem;
    font-size: 0.86rem;
    overflow-wrap: anywhere;
  }
  .invalid {
    color: #953c29;
  }
  @media (max-width: 600px) {
    form {
      padding: 1rem;
    }
    .entry {
      flex-direction: column;
    }
    .share {
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .share a {
      flex: 1;
      min-width: 0;
    }
    .share button {
      flex-basis: 100%;
      background: var(--paper);
      padding: 0.7rem;
    }
  }
</style>
