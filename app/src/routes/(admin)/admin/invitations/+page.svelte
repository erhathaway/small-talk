<script lang="ts">
  import type { PageProps } from "./$types";
  let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Invitations · Small Talk</title></svelte:head>
<h1>Provider invitations</h1>
<p>
  Approve an email address, then share the
  {#if data.registrationUrl}<a href={data.registrationUrl}>
      registration page
    </a>{:else}hosted registration page{/if}
  directly. No email is sent.
</p>
<form method="POST" class="fields">
  <label>Provider email<input type="email" name="email" required /></label>
  <button>Approve email</button>
  {#if form}<p role="status">{form.message}</p>{/if}
</form>
<h2>Approved addresses</h2>
{#each data.invitations as item (item.email)}
  <p>{item.email} · {item.acceptedAt ? "Registered" : "Pending"}</p>
{:else}<p>No invitations yet.</p>{/each}
