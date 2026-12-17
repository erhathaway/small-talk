<script lang="ts">
  // The URL identifies the version being viewed. Changing it recreates the
  // source drawer and progress reader without disturbing the client profile.
  import { invalidateAll } from "$app/navigation";
  import { page } from "$app/state";
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import Upload from "@lucide/svelte/icons/upload";
  import FileText from "@lucide/svelte/icons/file-text";
  import ChatHistory from "../../../../../lib/ai-chat/ChatHistory.svelte";
  import ChatDock from "../../../../../lib/ai-chat/ChatDock.svelte";
  import Overview from "./Overview.svelte";
  import RunResults from "../../../../../lib/extractions/RunResults.svelte";
  import ReportProgress from "./ReportProgress.svelte";
  import ClientEditor from "./ClientEditor.svelte";
  import UploadDialog from "./UploadDialog.svelte";
  import type { PageProps } from "./$types";
  let { data, form }: PageProps = $props();
  let client = $derived(data.client);
  let name = $derived(client.name || "Unnamed client");
  let current = $derived(data.versions.find((v) => v.id === data.selected));
  // Keep the version in the tab links so Back and reload return to the same report.
  let overview = $derived(page.url.searchParams.get("tab") === "overview");
  let chat = $derived(page.url.searchParams.get("tab") === "chat");
  let details = $derived(page.url.searchParams.get("tab") === "details");
  let version = $derived(current ? "version=" + current.id : "");
  let dock = $state<ChatDock>();
  let upload = $state<UploadDialog>();
  let remove = $state<HTMLDialogElement>();
  let amendResult = $state<HTMLDialogElement>();
  // An observation ID is unique only inside its extraction. Closing the
  // dialog must discard both the selected row and the unsaved form values.
  let selected = $state<{
    id: string;
    name: string;
    value: string;
    unit: string;
    report: number;
    collected: string;
  }>();
  const date = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  // The selected stream refreshes results immediately. A slower safety
  // check also catches background versions and interrupted streams. Twenty
  // seconds limits database traffic while still recovering without a reload.
  $effect(() => {
    if (!data.versions.some((v) => v.available && v.status === "processing"))
      return;
    const timer = setTimeout(() => void invalidateAll(), 20000);
    return () => clearTimeout(timer);
  });
</script>

<svelte:head>
  <title
    >{name} · {chat
      ? "AI Chat History"
      : overview
        ? "Overview"
        : details
          ? "Client details"
          : "Lab history"} · Small Talk</title
  >
</svelte:head>
<div class="workspace">
  <header>
    <a class="back" href="/clients"><ArrowLeft /> Clients</a>
    <div class="identity">
      <h1>{name}</h1>
      <small>ID {client.id.slice(0, 8)}</small>
    </div>
    <div class="tools">
      {#key client.id}<ClientEditor {client} version={current?.id} />{/key}
      {#if current || details}
        <button class="action" onclick={() => upload?.showModal()}>
          <Upload /> Upload PDF
        </button>
      {/if}
    </div>
  </header>
  <nav class="tabs" aria-label="Client workspace">
    <a
      href={"?tab=overview" + (version ? "&" + version : "")}
      aria-current={overview ? "page" : undefined}
    >
      Overview
    </a>
    <a
      href={version ? "?" + version : page.url.pathname}
      aria-current={!details && !overview && !chat ? "page" : undefined}
    >
      Lab history
    </a>
    <a
      href={"?tab=details" + (version ? "&" + version : "")}
      aria-current={details ? "page" : undefined}
    >
      Client details
    </a>
    <a
      href={"?tab=chat" + (version ? "&" + version : "")}
      aria-current={chat ? "page" : undefined}
    >
      AI Chat History
    </a>
  </nav>
  {#if form?.message}<p role="alert">{form.message}</p>{/if}
  {#if overview && current}
    {#key client.id}<Overview {data} />{/key}
  {:else if details}
    <section class="profile" aria-label="Client details">
      <dl>
        <div>
          <dt>Display name</dt>
          <dd>{client.name || "—"}</dd>
        </div>
        <div>
          <dt>Date of birth</dt>
          <dd>{client.context.birthDate || "—"}</dd>
        </div>
        <div>
          <dt>Sex as reported</dt>
          <dd>{client.context.sex || "—"}</dd>
        </div>
        {#each client.context.fields as field, i (i)}
          <div>
            <dt>{field.label}</dt>
            <dd>{field.value || "—"}</dd>
          </div>
        {/each}
        <div>
          <dt>Provider notes</dt>
          <dd>{client.context.notes || "No notes yet"}</dd>
        </div>
      </dl>
    </section>
  {:else if chat}
    <ChatHistory threads={data.conversations} show={(id) => dock?.show(id)} />
  {:else}
    {#if current}
      <div class="columns">
        <nav class="reports" aria-label="Reports">
          <h2>Reports</h2>
          {#each data.versions as v (v.id)}
            <a
              href={"?version=" + v.id}
              aria-current={current.id === v.id ? "page" : undefined}
            >
              <strong>{v.name}</strong>
              <small>
                {date.format(new Date(v.created))} · v{v.version} · PDF {v.documentId.slice(
                  0,
                  8,
                )}
              </small>
              <small class="report-status">
                {v.status === "processing"
                  ? "Processing…"
                  : v.status === "failed"
                    ? "Failed"
                    : "Ready"}
                {#if v.version > 1}
                  <span class="pill reprocessed">Reprocessed</span>
                {/if}
                {#if v.duplicate}
                  <span class="pill duplicate">Duplicate PDF</span>
                {/if}
              </small>
            </a>
          {/each}
        </nav>
        {#key current.id}
          {@const source =
            "/clients/" + client.id + "/reports/" + current.id + "/file"}
          <article>
            <div class="top">
              <div>
                <small>Lab results · Version {current.version}</small>
                <h2>{current.name}</h2>
              </div>
              <div class="tools">
                {#if current.available && (!data.original || data.original === "available")}<a
                    class="inline"
                    href={source}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <FileText /> PDF
                  </a>
                  <form method="POST" action="?/reprocess">
                    <input
                      type="hidden"
                      name="documentId"
                      value={current.documentId}
                    />
                    <button
                      class="inline"
                      disabled={data.versions.some(
                        (v) =>
                          v.documentId === current?.documentId &&
                          v.status === "processing",
                      )}
                    >
                      Reprocess
                    </button>
                  </form>{/if}
                <button
                  class="inline danger"
                  onclick={() => remove?.showModal()}
                >
                  Remove
                </button>
              </div>
            </div>
            {#if current.duplicate}<p class="notice">
                This PDF matches an earlier upload for this client. Both copies
                are kept.
              </p>{/if}
            {#if !current.available}
              <p class="notice">
                Open the workspace where this PDF was uploaded to view the
                original, follow processing or reprocess it.
              </p>
            {/if}
            {#if data.document}
              {#if current.status === "ready_with_issues" || data.document.uncertain}<p
                  class="notice"
                >
                  Some information could not be confirmed. Check the original
                  PDF before using these results.
                </p>{/if}
              <RunResults
                document={data.document}
                source={current.available ? source : undefined}
              >
                {#snippet amend(row, report, collected)}
                  {@const correction = data.corrections.find(
                    (c) => c.observationId === row.id,
                  )}
                  <button
                    class="amend"
                    aria-label={"Review correction for " + row.name}
                    onclick={() => {
                      selected = {
                        id: row.id,
                        name: row.name,
                        value: row.value,
                        unit: row.unit,
                        report,
                        collected,
                      };
                      amendResult?.showModal();
                    }}
                  >
                    {correction ? "Edited · " + correction.value : "Correct"}
                  </button>
                {/snippet}
              </RunResults>
            {:else if current.status === "processing" && current.available}
              <ReportProgress
                stream={"/clients/" +
                  client.id +
                  "/reports/" +
                  current.id +
                  "/stream"}
              />
            {:else if data.original === "unavailable"}
              <p role="alert">
                PDF storage is temporarily unavailable. Try again later.
              </p>
            {:else if data.original === "missing"}
              <p role="alert">
                The upload did not finish. Upload the PDF again to process it.
              </p>
            {:else if current.status === "failed" && !current.started}
              <p role="alert">
                Your PDF was saved, but processing couldn’t start. Choose
                Reprocess to try again with the saved PDF.
              </p>
            {:else if current.status === "failed"}
              <p role="alert">
                This version could not be processed. Check the original PDF and
                reprocess it or upload a replacement.
              </p>
            {/if}
            <dialog bind:this={remove} aria-label="Remove PDF">
              <h2>Remove {current.name}?</h2>
              <p>PDF {current.documentId.slice(0, 8)} · {name}</p>
              <p>
                This permanently removes the PDF, all its reports, extraction
                versions and corrections. Other uploads stay in this client’s
                history.
              </p>
              <form class="dialog-head" method="POST" action="?/remove">
                <input
                  type="hidden"
                  name="documentId"
                  value={current.documentId}
                />
                <button
                  type="button"
                  class="inline"
                  onclick={() => remove?.close()}
                >
                  Cancel
                </button>
                <button class="action danger" name="confirm" value="remove">
                  Remove PDF
                </button>
              </form>
            </dialog>
            <dialog
              onclose={() => (selected = undefined)}
              bind:this={amendResult}
              aria-label="Correct result"
            >
              {#if selected}
                <div class="dialog-head">
                  <h2>{selected.name}</h2>
                  <button class="inline" onclick={() => amendResult?.close()}>
                    Close
                  </button>
                </div>
                <p>
                  Report {selected.report} · Collected {selected.collected}
                </p>
                <p>Original result · {selected.value} {selected.unit}</p>
                {#each data.corrections.filter((c) => c.observationId === selected?.id) as entry (entry.id)}
                  <p>
                    <strong>{entry.value}</strong> · {entry.reason}<br /><small>
                      {new Date(entry.created).toLocaleString()}
                    </small>
                  </p>
                {/each}
                <form class="fields" method="POST" action="?/correct">
                  <input
                    type="hidden"
                    name="extractionId"
                    value={current.id}
                  /><input
                    type="hidden"
                    name="observationId"
                    value={selected.id}
                  />
                  <label>
                    Corrected value in reported units<input
                      name="value"
                      required
                      maxlength="160"
                    />
                  </label>
                  <label>
                    Reason<textarea name="reason" required maxlength="600"
                    ></textarea>
                  </label>
                  <small>
                    Changes stay with this version. The original result and
                    correction history are preserved.
                  </small>
                  <button>Save correction</button>
                </form>
              {/if}
            </dialog>
          </article>
        {/key}
      </div>
    {:else}
      <section class="empty">
        <div class="papers" aria-hidden="true">
          <div class="sheet"><span></span><span></span><span></span></div>
        </div>
        <h2>No lab reports yet</h2>
        <button class="action" onclick={() => upload?.showModal()}>
          <Upload /> Choose a PDF
        </button>
      </section>
    {/if}
  {/if}
  {#key client.id}
    <ChatDock
      clientId={client.id}
      {name}
      bind:this={dock}
      extractionId={current?.id}
      initial={page.url.searchParams.get("conversation") ?? undefined}
      enabled={data.chatEnabled}
      admin={data.chatAdmin}
    />
  {/key}
</div>
<!-- A file selected for one client must never follow navigation to another. -->
{#key client.id}
  <UploadDialog bind:this={upload} {name} fixtures={data.fixtures} />
{/key}

<style>
  .workspace {
    max-width: 80rem;
    margin: auto;
    padding: 1.55rem var(--pad) 5.5rem;
    overflow-wrap: anywhere;
    font-size: 0.9rem;
  }
  .back,
  .top,
  .tools {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  /* Equal outer tracks keep the name centered even though the actions
     take up more space than the back link. */
  header {
    display: grid;
    grid-template-columns: 1fr minmax(0, 35%) 1fr;
    gap: 0.5rem;
    align-items: center;
    margin-bottom: 1.28rem;
  }
  .back {
    width: fit-content;
    color: var(--muted);
    text-decoration: none;
    font-size: 0.88rem;
    font-weight: 520;
  }
  .back:hover {
    color: var(--ink);
  }
  .identity {
    text-align: center;
  }
  h1 {
    font: 400 2.1rem/1.15 var(--display);
    text-transform: uppercase;
    letter-spacing: -0.02em;
  }
  small {
    color: var(--muted);
    font-size: 0.79rem;
  }
  .identity small {
    display: block;
    margin-top: 0.24rem;
    letter-spacing: 0.015em;
  }
  header .tools {
    justify-self: end;
    flex-wrap: nowrap;
    white-space: nowrap;
  }
  .tabs {
    display: flex;
    justify-content: center;
    gap: 1.8rem;
    border-bottom: 1px solid var(--line);
    font-size: 0.88rem;
    margin-bottom: 1.25rem;
    font-weight: 490;
    color: var(--muted);
  }
  .tabs a {
    position: relative;
    padding: 0.73rem 0.18rem;
    text-decoration: none;
  }
  .tabs a:hover {
    color: var(--ink);
  }
  .tabs [aria-current] {
    color: var(--ink);
    font-weight: 650;
  }
  .tabs [aria-current]::after {
    content: "";
    position: absolute;
    bottom: -1px;
    left: 0;
    right: 0;
    height: 3px;
    background: var(--gold);
    border-radius: 5px;
  }
  .profile {
    max-width: 46rem;
    margin: auto;
    padding: 0 1.3rem;
  }
  dl {
    margin: 0;
  }
  dl div {
    display: grid;
    grid-template-columns: 32% 1fr;
    gap: 1rem;
    padding: 1.1rem 0;
  }
  dl div + div {
    border-top: 1px solid var(--canvas);
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    white-space: pre-wrap;
  }
  .columns {
    display: grid;
    grid-template-columns: minmax(13rem, 26%) minmax(0, 1fr);
    gap: 1.2rem;
    align-items: start;
  }
  article,
  .reports,
  section {
    background: white;
    border: 1px solid var(--line);
    border-radius: 0.8rem;
  }
  .reports {
    max-height: 80dvh;
    overflow: auto;
    position: sticky;
    top: 1rem;
  }
  .reports h2,
  .reports a {
    display: grid;
    gap: 0.35rem;
    padding: 0.95rem 1rem;
    font-size: 0.9rem;
  }
  .reports a {
    border-top: 1px solid var(--line);
    text-decoration: none;
  }
  .report-status {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .pill {
    border: 1px solid;
    border-radius: 999px;
    font-size: 0.69rem;
    font-weight: 600;
    padding: 0.1rem 0.48rem;
  }
  .reprocessed {
    border-color: #c8d8e5;
    background: #edf4fa;
    color: #305473;
  }
  .duplicate {
    border-color: #e7c998;
    background: #fff3df;
    color: #814713;
  }
  .reports a:hover {
    background: var(--paper);
  }
  .reports [aria-current] {
    background: var(--selected);
    box-shadow: inset 4px 0 var(--gold);
  }
  article {
    padding: 1.3rem;
    min-width: 0;
  }
  .top {
    justify-content: space-between;
    margin-bottom: 1.6rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid var(--line);
  }
  .top h2 {
    margin-top: 0.24rem;
  }
  .tools {
    font-size: 0.83rem;
  }
  .danger {
    color: #902d17;
  }
  .notice {
    margin: 0 0 1.2rem;
    font-size: 0.83rem;
    background: var(--selected);
    padding: 0.8rem;
    border-radius: 0.5rem;
  }
  .empty {
    display: grid;
    justify-items: center;
    gap: 1.25rem;
    padding: clamp(3rem, 8vh, 5rem) 1rem;
    text-align: center;
  }
  .empty h2 {
    font-size: 1.3rem;
    font-weight: 560;
    line-height: 1.3;
  }
  .empty .action {
    padding: 0.78rem 1.2rem;
    min-height: 44px;
    font-size: 0.93rem;
    gap: 0.6rem;
  }
  .papers {
    position: relative;
    width: 2.7rem;
    height: 3.3rem;
    margin: 0.25rem 0 0.1rem;
  }
  .papers::before,
  .sheet {
    position: absolute;
    inset: 0;
    border: 1.5px solid var(--ink);
    border-radius: 0.4rem;
  }
  .papers::before {
    content: "";
    background: var(--lemon);
    transform: translate(-0.32rem, -0.15rem) rotate(-12deg);
  }
  .sheet {
    display: grid;
    align-content: center;
    gap: 0.35rem;
    padding: 0.5rem;
    background: var(--surface);
    transform: translateX(0.26rem) rotate(6deg);
  }
  .sheet span {
    height: 1.5px;
    border-radius: 1rem;
    background: var(--ink);
  }
  .sheet span:first-child {
    width: 45%;
    height: 0.28rem;
    background: var(--gold);
  }
  .sheet span:last-child {
    width: 72%;
  }
  .amend {
    text-decoration: underline;
    text-underline-offset: 0.2em;
    max-width: 10rem;
    white-space: normal;
  }
  @media (max-width: 850px) {
    .workspace {
      padding-top: 1rem;
    }
    header {
      grid-template-columns: 1fr auto;
      row-gap: 1.35rem;
      margin-bottom: 0.65rem;
    }
    .identity {
      grid-column: 1/-1;
      grid-row: 2;
    }
    .tabs {
      gap: clamp(0.35rem, 2vw, 1.15rem);
      text-align: center;
      align-items: stretch;
      font-size: clamp(0.78rem, 3.4vw, 0.88rem);
    }
    .tabs a {
      display: grid;
      align-items: center;
    }
    header .tools :global(button) {
      padding: 0.62rem 0.6rem;
    }
  }
  @media (max-width: 500px) {
    dl div {
      grid-template-columns: 1fr;
      gap: 0.3rem;
    }
  }
  @media (max-width: 900px) {
    .columns {
      grid-template-columns: minmax(0, 1fr);
    }
    .reports {
      position: static;
      max-height: 13rem;
    }
    .tools {
      gap: 0.2rem;
    }
    article {
      padding: 1rem;
    }
  }
</style>
