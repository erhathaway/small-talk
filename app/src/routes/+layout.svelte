<script lang="ts">
  import "../app.css";
  // Keep font faces in one persistent stylesheet. Vite replaces injected
  // styles during hydration, which can briefly restore fallback fonts.
  import fonts from "../fonts.css?url";
  import inter from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
  import oswald from "@fontsource-variable/oswald/files/oswald-latin-wght-normal.woff2?url";
  import anton from "@fontsource/anton/files/anton-latin-400-normal.woff2?url";
  import Notifications from "../lib/ai-chat/Notifications.svelte";
  import Users from "@lucide/svelte/icons/users";
  import User from "@lucide/svelte/icons/user";
  import Database from "@lucide/svelte/icons/database";
  import GitBranch from "@lucide/svelte/icons/git-branch";
  import HardDrive from "@lucide/svelte/icons/hard-drive";
  import LocalResourceDialog from "../lib/LocalResourceDialog.svelte";
  import Workflow from "@lucide/svelte/icons/workflow";
  import ArrowUpRight from "@lucide/svelte/icons/arrow-up-right";
  import Files from "@lucide/svelte/icons/files";
  import ContactRound from "@lucide/svelte/icons/contact-round";
  import { page } from "$app/state";
  import type { LayoutProps } from "./$types";
  let { children, data }: LayoutProps = $props();
  let resources = $state<LocalResourceDialog>();
  const tools = [
    { key: "storage", name: "Storage", icon: HardDrive },
    { key: "database", name: "Database", icon: Database },
  ] as const;
  let account = $state<HTMLDialogElement>();
  let workspace = $derived(
    page.route.id === "/sample" ||
      page.route.id?.endsWith("/[clientId]/reports"),
  );
</script>

<svelte:head>
  {#each [inter, oswald, anton] as font (font)}
    <link
      rel="preload"
      href={font}
      as="font"
      type="font/woff2"
      crossorigin="anonymous"
    />
  {/each}
  <link rel="stylesheet" href={fonts} />
</svelte:head>

{#if page.route.id === "/(auth)/login" || (page.route.id === "/" && !data.signedIn)}
  {@render children()}
{:else}
  <aside aria-label="Workspace">
    <a href="/" class="brand">Small Talk</a>
    <nav aria-label="Workspace navigation">
      {#if data.provider || !data.signedIn}
        <a
          class="inline"
          href="/clients"
          aria-label="Clients"
          title="Clients"
          aria-current={page.url.pathname.startsWith("/clients")
            ? "page"
            : undefined}
        >
          <ContactRound /><span>Clients</span>
        </a>
      {/if}
      {#if data.provider}<Notifications />{/if}
      {#if data.admin}
        <section aria-labelledby="admin-heading">
          <h2 id="admin-heading">Admin</h2>
          <a
            class="inline"
            href="/admin/users"
            aria-label="Users"
            title="Users"
            aria-current={page.url.pathname.startsWith("/admin/users")
              ? "page"
              : undefined}
          >
            <Users /><span>Users</span>
          </a>
          <a
            class="inline"
            href="/admin/playground"
            aria-label="Playground"
            title="Playground"
            aria-current={page.url.pathname.startsWith("/admin/playground")
              ? "page"
              : undefined}
          >
            <Files /><span>Playground</span>
          </a>
          <a
            class="inline"
            href={data.dashboards?.workflows ?? "/admin/workflows"}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Workflows (opens in a new tab)"
            title="Open Workflows in a new tab"
          >
            <Workflow /><span>Workflows</span><span class="external">
              <ArrowUpRight />
            </span>
          </a>
          {#each tools as tool (tool.key)}
            {@const fields = data.localResources?.[tool.key]}
            {#snippet content()}
              <tool.icon /><span>{tool.name}</span><span class="external">
                <ArrowUpRight />
              </span>
            {/snippet}
            {#if fields}
              <button
                class="inline"
                aria-label={tool.name}
                title={tool.name}
                aria-haspopup="dialog"
                onclick={() => resources?.show(tool.name, fields)}
              >
                {@render content()}
              </button>
            {:else if data.dashboards}
              <a
                class="inline"
                href={data.dashboards[tool.key]}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={tool.name + " (opens in a new tab)"}
                title={"Open " + tool.name + " in a new tab"}
              >
                {@render content()}
              </a>
            {/if}
          {/each}
          <a
            class="inline"
            href="https://github.com/erhathaway/small-talk"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub (opens in a new tab)"
            title="Open the Small Talk repository on GitHub"
          >
            <GitBranch /><span>GitHub</span><span class="external">
              <ArrowUpRight />
            </span>
          </a>
        </section>
      {/if}
    </nav>
    <button
      class="inline"
      aria-label="Account"
      title="Account"
      aria-haspopup="dialog"
      onclick={() => account?.showModal()}
    >
      <User /><span>Account</span>
    </button>
  </aside>
  <main>
    {#if workspace}{@render children()}{:else}<div
        class={[
          "page",
          {
            extractions: page.url.pathname.startsWith("/admin/playground"),
            admin: page.route.id?.startsWith("/(admin)/"),
          },
        ]}
      >
        {@render children()}
      </div>{/if}
  </main>
  {#if data.localResources}<LocalResourceDialog bind:this={resources} />{/if}
  <dialog bind:this={account} aria-label="Account">
    <div class="dialog-head">
      <h2>Account</h2>
      <button class="inline" onclick={() => account?.close()}>Close</button>
    </div>
    {#if data.provider}<p>
        <a href="/account" onclick={() => account?.close()}>Manage account</a>
      </p>{/if}
    {#if data.development}<p>
        Local development · {data.admin ? "Provider + admin" : "Provider"}
      </p>
    {:else if data.signedIn}<form method="POST" action="/logout">
        <button class="action">Sign out</button>
      </form>
    {:else}<a class="action" href="/login" onclick={() => account?.close()}>
        Sign in
      </a>{/if}
  </dialog>
{/if}

<style>
  aside {
    position: fixed;
    inset: 0 auto 0 0;
    width: var(--rail);
    background: var(--lemon);
    border-right: 1px solid #ebd98b;
    display: flex;
    align-items: stretch;
    flex-direction: column;
    padding: 1.2rem 0.75rem 1rem;
    gap: 1.7rem;
    overflow-y: auto;
  }
  .brand {
    font: 440 1.65rem/1.3 var(--narrow);
    letter-spacing: -0.03em;
    margin-inline: 0.7rem;
    text-decoration: none;
  }
  nav,
  nav section {
    display: grid;
    gap: 0.25rem;
  }
  nav h2 {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin: 1.35rem 0.7rem 0.35rem;
    text-transform: uppercase;
    font-size: 0.67rem;
    font-weight: 680;
    letter-spacing: 0.12em;
    color: #78652c;
  }
  nav h2::after {
    content: "";
    height: 1px;
    flex: 1;
    background: #dccb83;
  }
  aside > button {
    margin-top: auto;
  }
  aside .inline {
    font-size: 0.91rem;
    font-weight: 510;
    justify-content: flex-start;
    gap: 0.65rem;
    padding: 0.68rem 0.7rem;
    color: #473e24;
    border-radius: 0.55rem;
  }
  aside .inline :global(svg) {
    width: 1.15rem;
    height: 1.15rem;
  }
  aside .external {
    display: flex;
    margin-left: auto;
    color: #78652c;
  }
  aside .external :global(svg) {
    width: 0.9rem;
    height: 0.9rem;
  }
  nav [aria-current] {
    background: color-mix(in srgb, var(--surface) 78%, var(--lemon));
    color: var(--ink);
    font-weight: 620;
  }
  main {
    margin-left: var(--rail);
    min-height: 100dvh;
    background: var(--paper);
  }
  .page {
    max-width: 46rem;
    margin: auto;
    padding: clamp(2rem, 8vh, 5rem) var(--pad);
  }
  .page.admin {
    max-width: 54rem;
  }
  .page.extractions {
    max-width: 78rem;
    padding-block: clamp(1.5rem, 5vh, 3.5rem);
  }
  .page :global(p) {
    margin-block: 1rem;
  }
  @media (max-width: 1050px) {
    aside .inline {
      justify-content: center;
      min-width: 44px;
      min-height: 44px;
      padding: 0;
    }
    aside .inline span,
    nav h2::after {
      display: none;
    }
    nav h2 {
      justify-content: center;
      margin-inline: 0;
      font-size: 0.59rem;
      letter-spacing: 0.08em;
    }
    .brand {
      margin: 0;
      font-size: 1.15rem;
      line-height: 1.05;
      text-align: center;
    }
  }
  @media (max-width: 700px) {
    aside {
      position: static;
      width: auto;
      flex-direction: row;
      align-items: center;
      gap: 0.25rem;
      padding: 0.4rem 0.65rem;
      border: 0;
      overflow: visible;
    }
    .brand {
      margin: 0 auto 0 0.35rem;
      font-size: 1.35rem;
    }
    nav h2 {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    aside > button {
      margin: 0;
    }
    nav,
    nav section {
      display: flex;
      gap: 0;
    }
    nav section {
      border-left: 1px solid #dccb83;
      margin-left: 0.2rem;
      padding-left: 0.2rem;
    }
    main {
      min-height: calc(100dvh - 3rem);
    }
  }
  @media (max-width: 475px) {
    aside:has(nav section) {
      padding-inline: 0.35rem;
      gap: 0;
    }
    aside:has(nav section) .inline {
      min-width: min(44px, calc((100vw - 6.5rem) / 8));
    }
    aside:has(nav section) .brand {
      font-size: 1.06rem;
      margin-left: 0.15rem;
      white-space: nowrap;
    }
  }
</style>
