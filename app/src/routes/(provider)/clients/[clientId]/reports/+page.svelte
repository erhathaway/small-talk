<script lang="ts">
  // The URL identifies the version being viewed. Changing it recreates the
  // source drawer and progress reader without disturbing the client profile.
  import { invalidateAll } from "$app/navigation";
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import Upload from "@lucide/svelte/icons/upload";
  import FileText from "@lucide/svelte/icons/file-text";
  import RunResults from "../../../../../lib/extractions/RunResults.svelte";
  import ReportProgress from "./ReportProgress.svelte";
  import ClientEditor from "./ClientEditor.svelte";
  import { maxPdfBytes } from "../../../../../../../types/client";
  import type { PageProps } from "./$types";
  let { data, form }: PageProps = $props();
  let client = $derived(data.client);
  let name = $derived(client.name || "Unnamed client");
  let current = $derived(data.versions.find((v) => v.id === data.selected));
  let upload: HTMLDialogElement;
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
  let file = $state<File>();
  let sending = $state(false);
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

<svelte:head><title>{name} · Lab reports · Small Talk</title></svelte:head>
<div class="workspace">
  <a class="back" href="/clients"><ArrowLeft /> Clients</a>
  <header>
    <div>
      <h1>{name}</h1>
      <small>
        {client.context.birthDate
          ? "Born " + client.context.birthDate + " · "
          : ""}{client.context.sex ? client.context.sex + " · " : ""}Synthetic
        client · ID {client.id.slice(0, 8)}
      </small>
    </div>
    <div class="tools">
      {#key client.id}<ClientEditor {client} version={current?.id} />{/key}
      <button class="action" onclick={() => upload.showModal()}>
        <Upload /> Upload PDF
      </button>
    </div>
  </header>
  {#if client.context.notes || client.context.fields.length}
    <details>
      <summary>Client context</summary>
      {#if client.context.notes}<p class="notes">{client.context.notes}</p>{/if}
      {#each client.context.fields as field, i (i)}<p>
          <strong>{field.label}</strong> · {field.value}
        </p>{/each}
    </details>
  {/if}
  {#if client.sample}<p>
      <a href="/sample">Open the illustrated sample report</a> · Separate from uploaded
      lab results.
    </p>{/if}
  {#if form?.message}<p role="alert">{form.message}</p>{/if}
  {#if current}
    <div class="columns">
      <nav aria-label="Lab history">
        <h2>Lab history</h2>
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
            <small>
              {v.status === "processing"
                ? "Processing…"
                : v.status === "failed"
                  ? "Failed"
                  : "Ready"}{v.duplicate ? " · Duplicate PDF" : ""}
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
              <button class="inline danger" onclick={() => remove?.showModal()}>
                Remove
              </button>
            </div>
          </div>
          {#if current.duplicate}<p class="notice">
              Another upload for this client has identical PDF content. Both
              copies are kept.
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
                Some information could not be confirmed. Check the original PDF
                before using these results.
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
              <p>Report {selected.report} · Collected {selected.collected}</p>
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
      <FileText />
      <h2>No lab reports yet</h2>
      <p>
        Upload a synthetic report to review its results alongside the original
        PDF.
      </p>
      <button class="action" onclick={() => upload.showModal()}>
        Choose a PDF
      </button>
    </section>
  {/if}
</div>
<dialog
  bind:this={upload}
  aria-label="Upload PDF"
  onclose={() => {
    upload.querySelector("form")?.reset();
    file = undefined;
    sending = false;
  }}
>
  <div class="dialog-head">
    <h2>Upload lab results</h2>
    <button class="inline" onclick={() => upload.close()}>Cancel</button>
  </div>
  <p>
    For <strong>{name}</strong>. Check that every report in the file belongs to
    this client.
  </p>
  <form
    method="POST"
    enctype="multipart/form-data"
    action="?/upload"
    onsubmit={() => (sending = true)}
  >
    <label>
      Synthetic PDF · up to 4 MB<input
        type="file"
        name="pdf"
        accept="application/pdf,.pdf"
        required
        onchange={(e) => (file = e.currentTarget.files?.[0])}
      />
    </label>
    {#if file && file.size > maxPdfBytes}<p role="alert">
        Choose a PDF under 4 MB.
      </p>{/if}
    <p>
      <small>
        Three AI readers will process this PDF. Gateway charges apply.
      </small>
    </p>
    <button
      class="action"
      disabled={sending || (!!file && file.size > maxPdfBytes)}
    >
      {sending ? "Uploading…" : "Upload and process"}
    </button>
  </form>
</dialog>

<style>
  .workspace {
    max-width: 80rem;
    margin: auto;
    padding: 2rem var(--pad);
    overflow-wrap: anywhere;
    font-size: 0.9rem;
  }
  .back,
  header,
  .top,
  .tools {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .back {
    width: fit-content;
    color: var(--muted);
    text-decoration: none;
    font-size: 0.84rem;
  }
  header,
  .top {
    justify-content: space-between;
    margin: 1.1rem 0 1.6rem;
  }
  h1 {
    font: 400 2.35rem/1.15 var(--display);
    text-transform: uppercase;
    letter-spacing: -0.02em;
  }
  small {
    color: var(--muted);
    font-size: 0.79rem;
  }
  details {
    margin-bottom: 1rem;
  }
  summary {
    cursor: pointer;
  }
  .notes {
    white-space: pre-wrap;
  }
  .columns {
    display: grid;
    grid-template-columns: minmax(13rem, 26%) minmax(0, 1fr);
    gap: 1.2rem;
    align-items: start;
  }
  article,
  nav,
  section {
    background: white;
    border: 1px solid var(--line);
    border-radius: 0.8rem;
  }
  nav {
    max-height: 80dvh;
    overflow: auto;
    position: sticky;
    top: 1rem;
  }
  nav h2,
  nav a {
    display: grid;
    gap: 0.35rem;
    padding: 0.95rem 1rem;
    font-size: 0.9rem;
  }
  nav a {
    border-top: 1px solid var(--line);
    text-decoration: none;
  }
  nav a:hover {
    background: var(--paper);
  }
  nav [aria-current] {
    background: var(--selected);
    box-shadow: inset 4px 0 var(--gold);
  }
  article {
    padding: 1.3rem;
    min-width: 0;
  }
  .top {
    margin-top: 0;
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
    text-align: center;
    padding: 4rem 1rem;
    color: var(--muted);
  }
  .empty h2 {
    color: var(--ink);
    margin-top: 0.7rem;
  }
  .empty :global(svg) {
    margin: auto;
    font-size: 2rem;
  }
  .amend {
    text-decoration: underline;
    text-underline-offset: 0.2em;
    max-width: 10rem;
    white-space: normal;
  }
  @media (max-width: 900px) {
    .columns {
      grid-template-columns: minmax(0, 1fr);
    }
    nav {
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
