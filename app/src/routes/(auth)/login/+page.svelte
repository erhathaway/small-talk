<script lang="ts">
  import { enhance } from "$app/forms";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import ArrowUpRight from "@lucide/svelte/icons/arrow-up-right";
  import Eye from "@lucide/svelte/icons/eye";
  import EyeOff from "@lucide/svelte/icons/eye-off";
  import Distribution from "../../../lib/Distribution.svelte";
  import type { PageProps } from "./$types";

  let { form }: PageProps = $props();
  let visible = $state(false);
  let pending = $state(false);
  let password = $state<HTMLInputElement>();
</script>

<svelte:head><title>Sign in · Small Talk</title></svelte:head>

<main>
  <header>
    <div class="masthead"><a href="/">Small Talk</a></div>
    <Distribution panel />
    <p>Bloodwork Review</p>
  </header>
  <section aria-labelledby="login">
    <h1 id="login">Sign in</h1>
    <form
      method="POST"
      use:enhance={({ cancel }) => {
        if (pending) return cancel();
        pending = true;
        visible = false;
        return async ({ result, update }) => {
          try {
            await update();
            if (result.type === "failure" && password) {
              password.value = "";
              password.focus();
            }
          } finally {
            pending = false;
          }
        };
      }}
    >
      <label>
        Email<input
          type="email"
          name="email"
          autocomplete="username"
          required
          readonly={pending}
        />
      </label>
      <div>
        <label for="password">Password</label>
        <div class="password">
          <input
            id="password"
            bind:this={password}
            type={visible ? "text" : "password"}
            name="password"
            autocomplete="current-password"
            required
            readonly={pending}
          />
          <button
            class="icon"
            disabled={pending}
            type="button"
            aria-label={visible ? "Hide password" : "Show password"}
            onclick={() => (visible = !visible)}
          >
            {#if visible}<EyeOff />{:else}<Eye />{/if}
          </button>
        </div>
      </div>
      {#if form && !pending}<p role="alert">{form.message}</p>{/if}
      <button class="submit" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}<ArrowRight />
      </button>
    </form>
    <p>Invited provider? <a href="/register">Create an account</a></p>
    <footer><a href="/sample">View sample report <ArrowUpRight /></a></footer>
  </section>
</main>

<style>
  main {
    --rule: 1px solid #524e47;
    min-height: 100dvh;
    display: grid;
    grid-template-columns: 56% 1fr;
    background: var(--paper);
  }
  header {
    display: grid;
    contain: size;
    grid-template-rows: auto minmax(0, 1fr) auto;
    grid-template-columns: minmax(0, 1fr);
    align-items: center;
    isolation: isolate;
    position: relative;
    overflow: clip;
    background: #faf2e8;
    border-right: var(--rule);
    padding: 0 2.8vw 3.5svh;
  }
  header::after {
    content: "";
    position: absolute;
    inset: 0;
    background: url("../../../lib/paper.svg");
    mix-blend-mode: multiply;
    opacity: 0.1;
    pointer-events: none;
  }
  .masthead {
    border-bottom: var(--rule);
    padding: 1.25vw 0;
  }
  .masthead a {
    display: inline-block;
    text-decoration: none;
    font: 400 3.1vw/1 var(--display);
    letter-spacing: -0.02em;
    transform: scaleX(0.78);
    transform-origin: left;
  }
  header p {
    font: 400 6.83vw/1.05 var(--display);
    letter-spacing: -0.016em;
    text-transform: uppercase;
    border-bottom: var(--rule);
    padding-bottom: 2.1vw;
  }
  section {
    width: min(74%, 25rem);
    place-self: center;
    padding: 3svh 0;
    font-size: clamp(16px, min(1.42vw, 2.4svh), 24px);
  }
  h1 {
    font: 400 min(3.7em, 8svh)/1.12 var(--display);
    letter-spacing: -0.025em;
  }
  form {
    display: grid;
    gap: 1.35em;
    margin: 2.2em 0 1.55em;
  }
  label {
    font-weight: 520;
    gap: 0.5em;
  }
  input {
    font-size: max(16px, 1em);
    font-weight: 400;
    border-color: var(--edge);
    border-radius: 0.43em;
    padding: 0.8em;
  }
  input:focus-visible {
    outline: 2px solid #2847da;
    outline-offset: 1px;
  }
  .password {
    position: relative;
    margin-top: 0.5em;
  }
  .password input {
    padding-right: 3.1em;
  }
  .icon {
    position: absolute;
    right: 0.28em;
    top: 50%;
    transform: translateY(-50%);
    width: max(44px, 2.45em);
    height: max(44px, 2.45em);
  }
  .submit,
  footer a {
    display: flex;
    align-items: center;
    gap: 0.45em;
  }
  .submit {
    min-height: 3.2em;
    justify-content: center;
    background: var(--ink);
    color: white;
    font-weight: 520;
    border-radius: 0.43em;
    margin-top: 0.45em;
  }
  .submit:hover {
    background: #203de0;
  }
  .submit:disabled {
    opacity: 0.68;
    cursor: wait;
  }
  section p,
  footer {
    font-size: 0.94em;
  }
  footer {
    margin-top: 2.2em;
    padding-top: 1.55em;
    border-top: 1px solid var(--edge);
  }
  footer a {
    width: fit-content;
    text-decoration: none;
  }
  footer a:hover {
    text-decoration: underline;
  }
  section a:hover {
    color: #203de0;
  }
  @media (max-width: 900px) {
    main {
      grid-template-columns: 48% 1fr;
    }
    header p {
      font-size: 5.75vw;
    }
    .masthead a {
      font-size: 2rem;
    }
    section {
      width: 82%;
    }
  }
  @media (max-width: 700px) and (min-height: 501px) {
    main {
      display: block;
    }
    header {
      contain: none;
      padding: 0 6vw;
      grid-template-rows: auto auto;
      border: 0;
    }
    .masthead {
      padding: 1rem 0;
    }
    .masthead a {
      font-size: 1.65rem;
    }
    header p {
      display: none;
    }
    section {
      width: min(88%, 26rem);
      padding: 3svh 0;
    }
    h1 {
      font-size: 2.85rem;
    }
    form {
      margin: 1.35rem 0;
      gap: 1rem;
    }
    footer {
      margin-top: 1.5rem;
      padding-top: 1rem;
    }
  }
  @media (max-height: 740px) {
    form {
      gap: 2svh;
      margin: 3svh 0 2svh;
    }
    footer {
      margin-top: 3svh;
      padding-top: 2svh;
    }
    input {
      padding-block: 0.65em;
    }
    .submit {
      min-height: 44px;
      margin: 0;
    }
    .masthead {
      padding-block: 1.4svh;
    }
  }
  @media (max-height: 500px) {
    section {
      width: min(92%, 25rem);
      padding: 1svh 0;
    }
    label {
      gap: 0.2em;
    }
    .password {
      margin-top: 0.2em;
    }
    h1 {
      font-size: 8svh;
    }
    form,
    footer {
      margin-block: 1.5svh;
    }
    footer {
      padding-top: 1svh;
    }
  }
</style>
