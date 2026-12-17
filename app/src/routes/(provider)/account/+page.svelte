<script lang="ts">
  import type { PageProps } from "./$types";
  let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Manage account · Small Talk</title></svelte:head>
<a href="/clients">Back to clients</a>
<h1>Manage account</h1>
<section>
  {#if data.deletionProtected}
    <h2>Protected account</h2>
    <p>This account is protected from deletion.</p>
  {:else}
    <h2>Delete account</h2>
    <p>
      Permanently remove your login, all your clients, their notes, uploaded
      PDFs, lab results and correction histories.
    </p>
    {#if data.admin}<p>This also removes your administrator access.</p>{/if}
    {#if data.development}
      <p>
        Account deletion requires a password sign-in. The local development
        shortcut cannot delete a managed account.
      </p>
    {:else}
      <form class="fields" method="POST">
        <label>
          Current password<input
            type="password"
            name="password"
            required
            autocomplete="current-password"
          />
        </label>
        <label>
          Type DELETE to confirm<input
            name="confirm"
            pattern="DELETE"
            autocomplete="off"
            required
          />
        </label>
        {#if form?.message}<p role="alert">{form.message}</p>{/if}
        <button>Delete my account permanently</button>
      </form>
    {/if}
  {/if}
</section>

<style>
  h1 {
    margin-block: 1rem;
  }
  section {
    background: white;
    border: 1px solid var(--line);
    padding: 1.35rem;
    border-radius: var(--radius);
  }
  p {
    line-height: 1.55;
    margin: 1rem 0;
  }
  .fields button {
    background: #932c16;
  }
</style>
