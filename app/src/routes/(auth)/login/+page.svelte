<script lang="ts">
  import type { PageProps } from "./$types";
  let { form }: PageProps = $props();
</script>

<svelte:head><title>Sign in · Small Talk</title></svelte:head>
<h1>Sign in</h1>
<form method="POST" class="fields">
  <label>
    Email<input type="email" name="email" autocomplete="email" required />
  </label>
  <label>
    Password<input
      type="password"
      name="password"
      autocomplete="current-password"
      required
    />
  </label>
  {#if form}<p role="alert">{form.message}</p>{/if}
  <button>Sign in</button>
</form>
<p>Invited provider? <a href="/register">Create an account</a></p>
<a href="/sample">View a sample report list</a>
