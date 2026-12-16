<script lang="ts">
  import type { PageProps } from "./$types";
  let { form }: PageProps = $props();
</script>

<svelte:head><title>Register · Small Talk</title></svelte:head>
<h1>Create a provider account</h1>
<p>Use the email address your administrator approved.</p>
<form method="POST" class="fields">
  <label>
    Name<input name="name" autocomplete="name" required maxlength="120" />
  </label>
  <label>
    Email<input type="email" name="email" autocomplete="email" required />
  </label>
  <label>
    Password<input
      type="password"
      name="password"
      autocomplete="new-password"
      required
      minlength="8"
      maxlength="128"
    />
  </label>
  {#if form}<p role="alert">{form.message}</p>{/if}
  <button>Create account</button>
</form>
<a href="/login">Sign in</a>
