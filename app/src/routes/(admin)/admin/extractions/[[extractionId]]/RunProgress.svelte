<script lang="ts">
  import { onMount } from "svelte";
  import { refreshAll } from "$app/navigation";
  import type { Progress } from "../../../../../../../types/extraction-run";
  import type { PageData } from "./$types";

  let { run }: { run: NonNullable<PageData["selected"]> } = $props();
  let events = $state<Record<string, Progress>>({});
  let disconnected = $state(false);
  let readings = $derived(
    Object.values(events).filter(
      (e) => e.stage === "read" || e.stage === "reviewed",
    ),
  );
  // Keep the latest retry for each reader, separate from its eventual
  // answer. Replaying the stream replaces the same event on reconnect.
  let failures = $derived(
    Object.values(events).filter(
      (e) =>
        e.stage === "read-failed" ||
        e.stage === "review-failed" ||
        (e.stage === "retrying" &&
          !events[
            key(e.slot ? "read-failed" : "review-failed", e.page, e.slot)
          ]),
    ),
  );
  function recovered(event: Progress) {
    return !!events[
      key(event.slot ? "read" : "reviewed", event.page, event.slot)
    ];
  }
  let pages = $derived(events.indexed?.pages ?? run.summary?.pages ?? 0);
  let checked = $derived(
    Object.values(events).filter((e) => e.stage === "checked").length,
  );
  let finished = $derived(!!run.summary);
  // A retry replaces the same stage on the same page and reader. The SDK
  // stream can replay old messages when a developer revisits a run.
  function key(stage: string, page?: number, slot?: number) {
    return [stage, page, slot].filter((x) => x !== undefined).join("-");
  }
  onMount(() => {
    if (!run.executionId) return;
    const feed = new EventSource("/admin/extractions/" + run.id + "/stream");
    feed.onopen = () => (disconnected = false);
    feed.onmessage = (message) => {
      const e: Progress = JSON.parse(message.data);
      events[key(e.stage, e.page, e.slot)] = e;
    };
    feed.onerror = () => {
      disconnected = true;
      if (finished || run.status === "failed") feed.close();
    };
    feed.addEventListener("end", () => {
      feed.close();
      if (!finished && run.status !== "failed") void refreshAll();
    });
    return () => feed.close();
  });
</script>

{#if run.status === "failed"}
  <p role="alert">
    The workflow failed. Check the execution in the Workflow inspector before
    running it again.
  </p>
{:else if run.status === "unavailable"}
  <p role="alert">
    The workflow status is unavailable. Refresh to check again.
  </p>
{:else if !finished}
  <strong aria-live="polite">
    {events.saved
      ? "Saving results"
      : events.assembling
        ? "Assembling reports"
        : pages
          ? checked + " of " + pages + " pages checked"
          : run.executionId
            ? "Indexing PDF"
            : "Waiting for a worker"}
  </strong>
  <progress max={pages || 1} value={pages ? checked : undefined}></progress>
{/if}
{#if disconnected}<small>
    {finished ? "Saved activity unavailable." : "Reconnecting to activity…"}
  </small>{/if}
{#if pages}
  <div class="scroll">
    <table>
      <thead>
        <tr>
          <th>Page</th>
          {#each run.models as _, i (i)}<th>Reader {i + 1}</th>{/each}
          <th>Evidence</th><th>Image</th>
        </tr>
      </thead>
      <tbody>
        {#each Array(pages) as _, i (i)}
          {@const page = i + 1}
          <tr>
            <th>{page}</th>
            {#each run.models as model, j (j)}
              {@const reading = events[key("read", page, j + 1)]}
              <td title={model} class={{ done: !!reading }}>
                {reading
                  ? ((reading.elapsedMs ?? 0) / 1000).toFixed(1) + "s"
                  : events[key("read-failed", page, j + 1)]
                    ? "Failed"
                    : run.status === "failed" || finished
                      ? "—"
                      : events[key("retrying", page, j + 1)]
                        ? "Retrying…"
                        : events[key("reading", page, j + 1)]
                          ? "Reading…"
                          : "—"}
              </td>
            {/each}
            <td>{events[key("checked", page)] ? "Checked" : "—"}</td>
            <td>
              {events[key("reviewed", page)]
                ? "Reviewed"
                : events[key("review-failed", page)]
                  ? "Failed"
                  : run.status === "failed" || finished
                    ? "—"
                    : events[key("retrying", page)]
                      ? "Retrying…"
                      : events[key("reviewing", page)]
                        ? "Reading…"
                        : "—"}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}
{#if failures.length}
  <ul aria-label="Model request issues" aria-live="polite">
    {#each failures as event (key(event.stage, event.page, event.slot))}
      <li class={{ recovered: recovered(event) }}>
        Page {event.page} · {event.slot
          ? "Reader " + event.slot
          : "Image review"} · {event.reason ?? "Request failed"}
        {#if recovered(event)}
          · Recovered after {event.attempt}
          {event.attempt === 1 ? "retry" : "retries"}
        {:else if event.retryAt && run.status !== "failed" && !finished}
          · Attempt {(event.attempt ?? 0) + 1} of {event.maxAttempts} scheduled for
          {new Date(event.retryAt).toLocaleTimeString()}
        {:else if event.attempt}
          · {event.retryAt ? "Interrupted" : "Stopped"} after attempt {event.attempt}
        {/if}
      </li>
    {/each}
  </ul>
{/if}
{#if readings.length}
  <small>
    {readings.length} readings · {readings.every((r) => r.tokens != null)
      ? readings
          .reduce((n, r) => n + (r.tokens ?? 0), 0)
          .toLocaleString("en-US") + " tokens"
      : "Tokens unavailable"} · {readings.every((r) => r.cost != null)
      ? "$" + readings.reduce((n, r) => n + (r.cost ?? 0), 0).toFixed(5)
      : "Cost unavailable"}
  </small>
{/if}
<small>
  Readers · {run.models.join(", ")} · High reasoning<br />Image review · {run.visualModel}<br
  />Up to {run.pageConcurrency} pages per PDF · {run.concurrency} PDF limit
</small>
{#if run.executionId}<small>
    Workflow ID · <code>{run.executionId}</code>
  </small>{/if}

<style>
  progress {
    display: block;
    width: 100%;
    accent-color: var(--gold);
    margin: 0.5rem 0;
  }
  ul {
    list-style: none;
    padding: 0;
    font-size: 0.82rem;
    color: #874d0c;
  }
  li {
    margin: 0.5rem 0;
  }
  .recovered {
    color: #326049;
  }
  .scroll {
    overflow: auto;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    text-align: left;
    font-variant-numeric: tabular-nums;
    font-size: 0.82rem;
  }
  th,
  td {
    padding: 0.65rem 0.5rem;
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
  }
  th {
    font-weight: 550;
  }
  .done {
    color: #326049;
    background: #f1f8f2;
  }
  small {
    display: block;
    margin-top: 0.8rem;
    color: var(--muted);
    overflow-wrap: anywhere;
    line-height: 1.65;
  }
</style>
