<script lang="ts">
  // Suggestions fill the composer so the provider can refine a question
  // before sending it to the model.
  import FileText from "@lucide/svelte/icons/file-text";
  import Chart from "@lucide/svelte/icons/chart-no-axes-combined";
  import Notes from "@lucide/svelte/icons/notebook-pen";
  import Search from "@lucide/svelte/icons/search";
  import Arrow from "@lucide/svelte/icons/arrow-up-right";
  let {
    hasReport,
    choose,
    enabled,
  }: { hasReport: boolean; choose: (text: string) => void; enabled: boolean } =
    $props();
  const prompts = $derived(
    hasReport
      ? [
          { icon: FileText, text: "Summarize this lab report" },
          { icon: Chart, text: "What’s changed since the last test?" },
          { icon: Notes, text: "Review the client’s notes" },
        ]
      : [
          { icon: Notes, text: "Summarize the client’s notes" },
          { icon: FileText, text: "What do we know about this client?" },
          { icon: Search, text: "Research a topic on the web" },
        ],
  );
</script>

<div class="welcome">
  <div class="print" aria-hidden="true"></div>
  <h2>What would you like to explore?</h2>
  <p>
    {hasReport
      ? "Ask about results, compare tests or check the original PDF."
      : "Explore client notes or ask a question. Upload a PDF to review lab results."}
  </p>
  <div class="prompts">
    {#each prompts as prompt (prompt.text)}
      <button disabled={!enabled} onclick={() => choose(prompt.text)}>
        <prompt.icon />
        {prompt.text}
        <Arrow />
      </button>
    {/each}
  </div>
</div>

<style>
  .welcome {
    width: 100%;
    max-width: 26rem;
    text-align: center;
    margin: auto;
    flex: none;
  }
  .print {
    width: 9rem;
    aspect-ratio: 2.3;
    margin: 0 auto 1.1rem;
    background: url("../cobalt-print.png") no-repeat center 31.111% / 100% auto;
    mix-blend-mode: multiply;
    mask-image: radial-gradient(ellipse 63% 57%, black 62%, transparent 100%);
  }
  h2 {
    font-size: 1.38em;
    line-height: 1.25;
    font-weight: 640;
    letter-spacing: -0.045em;
    text-wrap: balance;
  }
  p {
    margin: 0.55rem auto 1.5rem;
    max-width: 20rem;
    color: var(--muted);
    font-size: 0.96em;
    line-height: 1.5;
    text-wrap: balance;
  }
  .prompts {
    display: grid;
    gap: 0.46rem;
  }
  button {
    display: flex;
    align-items: center;
    text-align: left;
    gap: 0.72rem;
    font-size: 0.95em;
    font-weight: 500;
    line-height: 1.4;
    background: var(--surface);
    border: 1px solid #ded9d1;
    border-radius: 0.83rem;
    padding: 0.85rem 0.9rem;
  }
  button:enabled:hover {
    background: var(--selected);
    border-color: #cbaa48;
  }
  button :global(svg:last-child) {
    margin-left: auto;
    color: var(--muted);
    width: 1.04em;
  }
  @media (max-height: 590px) {
    .print {
      display: none;
    }
    p {
      margin-bottom: 0.8rem;
    }
    button {
      padding: 0.55rem 0.75rem;
    }
  }
</style>
