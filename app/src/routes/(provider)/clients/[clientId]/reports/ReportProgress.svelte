<script lang="ts">
  // The scanner shows activity, not a time estimate. Pages can finish in
  // any order. Only the workflow events advance the counts and stage.
  import { invalidateAll } from "$app/navigation";
  import { onMount } from "svelte";
  import FileText from "@lucide/svelte/icons/file-text";
  import Check from "@lucide/svelte/icons/check";
  import { trackReport } from "../../../../../lib/extractions/report-progress";
  import type { ProviderProgress } from "../../../../../../../types/extraction-run";

  let { stream }: { stream: string } = $props();
  const labels = ["Prepare", "Read", "Check", "Save"];
  const titles = [
    "Preparing your PDF",
    "Reading lab results",
    "Checking results against the PDF",
    "Saving lab results",
  ];
  const update = trackReport();
  let status = $state(update({ stage: "indexing" }));
  let reconnecting = $state(false);

  // The parent keys this view by version. Returning to a run replays the
  // saved events, while a network reconnect resumes from the last event ID.
  onMount(() => {
    let feed: EventSource;
    let retry: ReturnType<typeof setTimeout>;
    function subscribe() {
      feed = new EventSource(stream);
      feed.onopen = () => {
        reconnecting = false;
      };
      feed.onmessage = ({ data }) => {
        const event: ProviderProgress = JSON.parse(data);
        status = update(event);
      };
      feed.addEventListener("end", () => {
        feed.close();
        void invalidateAll();
      });
      feed.onerror = () => {
        reconnecting = true;
        // EventSource retries broken connections itself, except when the
        // endpoint was unavailable at startup and the browser closed it.
        // Give the server five seconds to recover before a fresh subscription.
        if (feed.readyState === EventSource.CLOSED)
          retry = setTimeout(subscribe, 5000);
      };
    }
    subscribe();
    return () => {
      clearTimeout(retry);
      feed.close();
    };
  });
</script>

<div class="processing">
  <div class="scan" aria-hidden="true">
    <FileText size={38} strokeWidth={1.45} />
  </div>
  <div role="status" aria-atomic="true">
    <h3>{titles[status.step]}</h3>
    <p>
      {#if reconnecting}
        Reconnecting to live updates…
      {:else if status.retrying}
        Retrying a reading automatically…
      {:else if status.step === 3}
        Putting the reports and source links together.
      {:else if status.step === 2 && status.reviewing}
        Checking details on {status.reviewing} page{status.reviewing === 1
          ? ""
          : "s"} against the original image.
      {:else if status.pages}
        {status.readings} of {status.expected} readings complete · {status.checked}
        of {status.pages}
        {status.pages === 1 ? "page" : "pages"} checked
      {:else}
        {#if status.step === 1}
          Comparing independent readings of the PDF.
        {:else}
          Finding pages and locating text.
        {/if}
      {/if}
    </p>
  </div>
  <ol aria-label="Processing stages">
    {#each labels as label, i (label)}
      <li
        class:done={i < status.step}
        aria-current={i === status.step ? "step" : undefined}
      >
        <span>
          {#if i < status.step}<Check size={14} strokeWidth={3} />{/if}{label}
        </span>
      </li>
    {/each}
  </ol>
  <p>
    We read each page three times and compare the results.<br />
    You can leave this page and return to Lab history.
  </p>
</div>

<style>
  .processing {
    padding: clamp(1.5rem, 4vw, 3rem) 0;
    text-align: center;
    color: var(--muted);
    font-size: 0.84rem;
  }
  .scan {
    display: grid;
    place-items: center;
    width: 4.4rem;
    aspect-ratio: 1;
    margin: 0 auto 1.1rem;
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: 1rem;
    position: relative;
    color: var(--ink);
  }
  .scan::after {
    content: "";
    position: absolute;
    width: 70%;
    height: 3px;
    background: var(--gold);
    box-shadow:
      0 0 0 1px var(--lemon),
      0 2px 7px var(--gold);
    border-radius: 1rem;
    animation: scan 1.6s ease-in-out infinite alternate;
  }
  h3 {
    color: var(--ink);
    font-size: 1.18rem;
    margin: 0 0 0.4rem;
  }
  ol {
    display: flex;
    gap: 0.4rem;
    list-style: none;
    max-width: 26rem;
    padding: 0;
    margin: 1.7rem auto 2rem;
  }
  li {
    flex: 1;
    font-size: 0.76rem;
  }
  li::before {
    content: "";
    display: block;
    height: 0.34rem;
    border-radius: 1rem;
    margin-bottom: 0.55rem;
    background: var(--canvas);
  }
  span {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.18rem;
  }
  .done::before {
    background: var(--ink);
  }
  [aria-current] {
    color: var(--ink);
    font-weight: 650;
  }
  [aria-current]::before {
    background: linear-gradient(
      105deg,
      var(--gold) 30%,
      var(--lemon) 50%,
      var(--gold) 70%
    );
    background-size: 300% 100%;
    animation: sweep 1.9s linear infinite;
  }
  @keyframes scan {
    from {
      transform: translateY(-1rem);
    }
    to {
      transform: translateY(1rem);
    }
  }
  @keyframes sweep {
    from {
      background-position: 100% 0;
    }
    to {
      background-position: 0 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .scan::after,
    [aria-current]::before {
      animation: none;
    }
  }
</style>
