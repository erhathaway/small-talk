<script lang="ts">
  import { refreshAll } from "$app/navigation";
  import FileText from "@lucide/svelte/icons/file-text";
  import RotateCw from "@lucide/svelte/icons/rotate-cw";
  import FlaskConical from "@lucide/svelte/icons/flask-conical";
  import RunDialog from "./RunDialog.svelte";
  import RunProgress from "./RunProgress.svelte";
  import UsagePills from "../../../../../lib/extractions/UsagePills.svelte";
  import RunResults from "../../../../../lib/extractions/RunResults.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  let dialog: RunDialog;
  let selected = $derived(data.selected);
  let tab = $state<{ id: string; title: string }>();
  let current = $derived(
    tab?.id === selected?.id
      ? tab?.title
      : data.document
        ? "Results"
        : "Activity",
  );
  const date = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "UTC",
  });
  const active = (status: string) =>
    status === "queued" || status === "running";

  // The selected run streams its own progress. Refresh the history while
  // other jobs are queued, and recover if a run ends without a final event.
  $effect(() => {
    if (!data.runs.some((run) => active(run.status))) return;
    const timer = setTimeout(() => void refreshAll(), 5000);
    return () => clearTimeout(timer);
  });
</script>

<svelte:head><title>PDF extractions · Small Talk</title></svelte:head>
<div class="heading">
  <div>
    <h1>PDF extractions</h1>
    <span>
      Review synthetic reports and trace the evidence behind each result.
    </span>
  </div>
  <RunDialog bind:this={dialog} {data} />
</div>
{#if !selected}
  <div class="empty">
    <FlaskConical />
    <h2>Run your first extraction</h2>
    <span>
      Choose a Labcorp sample or upload a synthetic PDF to see the workflow in
      action.
    </span>
  </div>
{:else}
  {@const base = "/admin/extractions/" + selected.id}
  <div class="workspace">
    <nav aria-label="Run history">
      <h2>Run history <span>{data.runs.length}</span></h2>
      {#each data.runs as run (run.id)}
        <a
          href={"/admin/extractions/" + run.id}
          aria-current={selected.id === run.id ? "page" : undefined}
        >
          <strong>{run.name}</strong>
          <small>{date.format(new Date(run.created))} UTC</small>
          <small
            class={[
              "status",
              {
                live: active(run.status),
                failed: run.status === "failed" || run.status === "unavailable",
              },
            ]}
          >
            {run.summary
              ? (run.models.length === 1 ? "Draft" : "Complete") +
                " · " +
                run.summary.reports +
                (run.summary.reports === 1 ? " report" : " reports")
              : run.status[0].toUpperCase() + run.status.slice(1)}
          </small>
          {#if run.summary}<UsagePills
              usage={run.summary.usage?.total}
              compact
            />{/if}
        </a>
      {/each}
    </nav>
    <article>
      <div class="top">
        <div>
          <small>
            {selected.fixture
              ? "Labcorp · " + selected.fixture
              : "Synthetic upload"} · {selected.models.length === 1
              ? "Draft"
              : "Consensus"}
          </small>
          <div class="run-heading">
            <h2>{selected.name}</h2>
            {#if selected.summary}<UsagePills
                usage={selected.summary.usage?.total}
              />{/if}
          </div>
          <small>
            {selected.summary
              ? selected.summary.pages +
                " pages · " +
                Math.round(
                  (selected.summary.finished -
                    (selected.started ?? Date.parse(selected.created))) /
                    1000,
                ) +
                "s · "
              : ""}{selected.id.slice(0, 8)}
          </small>
        </div>
        <div class="tools">
          <a
            href={base + "/file"}
            target="_blank"
            rel="noreferrer"
            class="inline"
          >
            <FileText />PDF
          </a>
          <button class="inline" onclick={() => dialog.open(true)}>
            <RotateCw />Run again
          </button>
        </div>
      </div>
      <div class="tabs">
        {#each ["Results", "Activity", "Issues", "Raw output"] as title (title)}
          <button
            aria-pressed={current === title}
            onclick={() => (tab = { id: selected.id, title })}
            disabled={!selected.summary && title !== "Activity"}
          >
            {title}{title === "Issues" && data.issues.length
              ? " (" + data.issues.length + ")"
              : ""}
          </button>
        {/each}
      </div>
      <div class="content">
        {#if current === "Results" && data.document}
          {#key base}
            <RunResults
              document={data.document}
              usage={selected.summary?.usage?.reports}
              source={base + "/file"}
            />{/key}
        {:else if current === "Issues"}
          {#each data.issues as issue, i (i)}<div class="issue">
              {issue}
            </div>{:else}<span>No review issues recorded.</span>{/each}
        {:else if current === "Raw output" && selected.summary}
          <div class="files">
            {#each [selected.models.length === 1 ? "draft.json" : "document.json", "review.json"] as file (file)}
              <a
                target="_blank"
                rel="noreferrer"
                href={base + "/file?name=" + file}
              >
                {file}
              </a>
            {/each}
          </div>
          {#each Array(selected.summary.pages) as _, i (i)}
            {@const page = i + 1}
            <details>
              <summary>Page {page}</summary>
              <div class="files">
                {#each ["candidate", "index", "targets"] as name (name)}
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={base +
                      "/file?name=pages/" +
                      page +
                      "/" +
                      name +
                      ".json"}
                  >
                    {name}.json
                  </a>
                {/each}
                {#each selected.models as _, j (j)}
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={base +
                      "/file?name=slots/" +
                      (j + 1) +
                      "/" +
                      page +
                      ".json"}
                  >
                    Reader {j + 1}
                  </a>
                {/each}
                {#if data.imagePages.includes(page)}
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={base + "/file?name=pages/" + page + "/review.json"}
                  >
                    Image review
                  </a>
                  {#if data.imageResponses.includes(page)}<a
                      target="_blank"
                      rel="noreferrer"
                      href={base + "/file?name=images/" + page + ".json"}
                    >
                      Image response
                    </a>{/if}
                {/if}
              </div>
            </details>
          {/each}
        {:else}
          {#key selected.executionId ?? selected.id}<RunProgress
              run={selected}
            />{/key}
        {/if}
      </div>
    </article>
  </div>
{/if}

<style>
  .heading,
  .top,
  .tools,
  .tabs,
  .files {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .heading,
  .top {
    justify-content: space-between;
  }
  .heading {
    margin-bottom: 1.6rem;
    gap: 1rem;
  }
  .heading span,
  .empty span,
  small,
  nav h2 span {
    color: var(--muted);
    font-size: 0.84rem;
  }
  .empty {
    display: grid;
    place-items: center;
    gap: 0.8rem;
    text-align: center;
    padding: 4rem 1rem;
  }
  .empty :global(svg) {
    width: 2.5rem;
    height: 2.5rem;
    stroke-width: 1.4;
  }
  .workspace {
    display: grid;
    grid-template-columns: minmax(13rem, 27%) minmax(0, 1fr);
    align-items: start;
    gap: 1.2rem;
  }
  article,
  nav,
  .empty {
    border: 1px solid var(--line);
    border-radius: 0.8rem;
    background: white;
  }
  nav {
    max-height: 74vh;
    overflow: auto;
  }
  nav h2 {
    font-size: 0.9rem;
    display: flex;
    justify-content: space-between;
    padding: 1rem;
  }
  nav a {
    display: grid;
    gap: 0.3rem;
    padding: 1rem;
    text-decoration: none;
    border-top: 1px solid var(--line);
  }
  nav a:hover {
    background: var(--paper);
  }
  nav a[aria-current] {
    background: var(--selected);
    box-shadow: inset 4px 0 var(--gold);
  }
  nav strong,
  .top h2 {
    overflow-wrap: anywhere;
    text-transform: capitalize;
  }
  nav strong {
    font-size: 0.9rem;
    font-weight: 580;
  }
  small {
    font-size: 0.75rem;
  }
  .status {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .status::before {
    content: "";
    width: 0.46rem;
    height: 0.46rem;
    border-radius: 50%;
    background: #437850;
  }
  .status.live::before {
    background: #c28d0b;
  }
  .status.failed::before {
    background: #a33b20;
  }
  .top,
  .content {
    padding: 1.3rem;
  }
  .run-heading {
    display: flex;
    align-items: center;
    gap: 0.25rem 0.65rem;
    flex-wrap: wrap;
    margin: 0.25rem 0;
  }
  .top h2 {
    margin: 0.2rem 0;
    font-size: 1.35rem;
  }
  .tools {
    font-size: 0.8rem;
    gap: 0;
  }
  .tabs {
    gap: 1.15rem;
    padding: 0 1.3rem;
    border-bottom: 1px solid var(--line);
  }
  .tabs button {
    padding: 0.65rem 0;
    border-bottom: 3px solid transparent;
    font-size: 0.86rem;
    color: var(--muted);
  }
  .tabs button[aria-pressed="true"] {
    border-color: var(--gold);
    color: var(--ink);
    font-weight: 600;
  }
  .tabs button:disabled {
    opacity: 0.55;
  }
  .files,
  details,
  .issue {
    padding: 0.75rem 0;
    font-size: 0.85rem;
  }
  .files {
    gap: 1rem;
  }
  details,
  .issue + .issue {
    border-top: 1px solid var(--line);
  }
  summary {
    cursor: pointer;
  }
  /* Once history stacks above the report, let it scroll out of the way. */
  @media (width > 900px) {
    nav {
      position: sticky;
      top: 1.2rem;
      scroll-padding-top: 3.4rem;
    }
    nav h2 {
      position: sticky;
      top: 0;
      background: var(--surface);
      box-shadow: 0 1px var(--line);
    }
  }
  @media (max-width: 900px) {
    .workspace {
      grid-template-columns: minmax(0, 1fr);
    }
    nav {
      max-height: 12rem;
    }
    nav a {
      padding: 0.7rem 1rem;
    }
    .tabs {
      gap: 0.7rem;
      padding: 0 0.85rem;
    }
    .tabs button {
      font-size: 0.78rem;
    }
    .content,
    .top {
      padding: 1rem;
    }
  }
</style>
