<script lang="ts">
  // Mount once per client. A thread switch detaches the old stream reader
  // while its child workflow continues saving the reply on the server.
  import { onMount, tick } from "svelte";
  import { Chat, type UIMessage } from "@ai-sdk/svelte";
  import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
  import {
    aiThread,
    aiThreadList,
    aiThreadId,
    type AiThread,
    type AiThreadList,
  } from "../../../../types/ai-conversations";
  import LabEvidence from "./LabEvidence.svelte";
  import ResearchCard from "./ResearchCard.svelte";
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import Plus from "@lucide/svelte/icons/plus";

  let {
    clientId,
    extractionId,
    enabled,
    admin,
    initial,
  }: {
    clientId: string;
    extractionId?: string;
    enabled: boolean;
    admin: boolean;
    initial?: string;
  } = $props();
  const api = $derived(`/clients/${clientId}/ai-conversations`);

  let threads = $state<AiThreadList>([]);
  let chat = $state.raw<Chat>();
  let draft = $state("");
  let loading = $state(true);
  let issue = $state("");
  let failures = $state<AiThread["failures"]>([]);
  let retryOf = $state<string | null>(null);
  let confirming = $state(false);
  let research = $state<AiThread["research"]>([]);
  let researchIssue = $state("");
  let timer: ReturnType<typeof setTimeout>;
  let log: HTMLDivElement;
  const busy = $derived(
    confirming || chat?.status === "submitted" || chat?.status === "streaming",
  );
  const dates = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const lifetime = new AbortController();
  onMount(() => {
    void openThread(initial);
    function onFocus() {
      if (chat && research.length) void refreshResearch(chat);
    }
    window.addEventListener("focus", onFocus);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", onFocus);
      lifetime.abort();
      void chat?.stop();
    };
  });

  async function read(url: string, method = "GET") {
    const response = await fetch(url, { method, signal: lifetime.signal });
    if (!response.ok) throw new Error("Conversation unavailable");
    return response.status === 204 ? null : response.json();
  }

  // Refresh cards without replacing a live chat instance or its draft.
  async function showResearch(thread: AiThread, reader: Chat) {
    if (reader !== chat || lifetime.signal.aborted) return;
    clearTimeout(timer);
    research = thread.research;
    researchIssue = "";
    if (!research.length) return;
    // A background turn appends ordinary messages. Keep the SDK reader and
    // unsent draft intact, and never replace a reply in mid-stream.
    if (
      !busy &&
      thread.messages.length > reader.messages.length &&
      reader.messages.every(
        (message, index) => thread.messages[index]?.id === message.id,
      )
    ) {
      reader.messages = thread.messages;
      failures = thread.failures;
      retryOf = thread.retryOf;
    }
    const unseen = research.filter(
      (job) => !job.seen && ["completed", "failed"].includes(job.status),
    );
    if (unseen.length && !document.hidden) {
      try {
        await Promise.all(
          unseen.map((job) => read(`/ai-research/${job.id}/seen`, "POST")),
        );
      } catch {
        if (reader === chat)
          researchIssue = "Couldn’t acknowledge the research notice.";
      }
    }
    window.dispatchEvent(new Event("ai-research"));
    if (reader !== chat || lifetime.signal.aborted) return;
    // Check every three seconds while a search, summary or assistant update is pending.
    if (
      (busy && thread.messages.length > reader.messages.length) ||
      research.some(
        (job) =>
          job.replyPending ||
          job.status === "starting" ||
          job.status === "running" ||
          (job.findings && !job.summary && !job.error),
      )
    ) {
      timer = setTimeout(() => void refreshResearch(reader), 3000);
    }
  }

  async function refreshResearch(reader: Chat) {
    try {
      await showResearch(
        aiThread.parse(await read(`${api}/${reader.id}`)),
        reader,
      );
    } catch {
      if (reader === chat && !lifetime.signal.aborted) {
        researchIssue = "Couldn’t load research updates. Retrying…";
        clearTimeout(timer);
        // Back off from the usual three-second interval during an outage.
        timer = setTimeout(() => void refreshResearch(reader), 10000);
      }
    }
  }

  function connect(thread: AiThread) {
    const messagesUrl = `${api}/${thread.id}/messages`;
    const run = thread.active?.runId;
    return new Chat<UIMessage>({
      id: thread.id,
      messages: thread.messages,
      generateId: () => crypto.randomUUID(),
      transport: new WorkflowChatTransport({
        api: messagesUrl,
        prepareSendMessagesRequest({ messages, body }) {
          const last = messages.at(-1);
          const part = last?.parts[0];
          if (last?.role !== "user" || part?.type !== "text")
            throw new Error("Expected a question");
          return {
            body: {
              messageId: last.id,
              text: part.text,
              extractionId,
              retryOf: body?.retryOf,
            },
            headers: { "content-type": "application/json" },
          };
        },
        prepareReconnectToStreamRequest({ api }) {
          return {
            api:
              run && api === `${messagesUrl}/${thread.id}/stream`
                ? `${messagesUrl}/${run}/stream`
                : api,
          };
        },
      }),
    });
  }

  async function openThread(id?: string) {
    loading = true;
    issue = "";
    try {
      await chat?.stop();
      clearTimeout(timer);
      research = [];
      researchIssue = "";
      chat = undefined;
      retryOf = null;
      failures = [];
      confirming = false;
      threads = aiThreadList.parse(await read(api));
      const chosen = id ?? threads[0]?.id;
      if (!chosen) return;
      const thread = aiThread.parse(await read(`${api}/${chosen}`));
      chat = connect(thread);
      void showResearch(thread, chat);
      failures = thread.failures;
      retryOf = thread.retryOf;
      if (thread.active?.runId) void perform(chat, "resume");
      else if (thread.active && enabled) {
        // Redeliver the saved last question with its original ID if the
        // request ended between reservation and child admission.
        void perform(chat, "redeliver");
      }
    } catch {
      issue = "Could not open this chat.";
    } finally {
      loading = false;
    }
  }

  async function send(event: SubmitEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy || loading || !enabled) return;
    if (!chat) {
      loading = true;
      try {
        const { id } = aiThreadId.parse(await read(api, "POST"));
        await openThread(id);
      } catch {
        loading = false;
        issue = "Could not start a chat.";
      }
    }
    if (!chat) return;
    draft = "";
    await perform(chat, "send", text);
  }

  // The SDK can finish streaming before the worker commits. Read the
  // authorized snapshot before showing a failure or offering a paid retry.
  async function perform(
    sender: Chat,
    action: "send" | "retry" | "resume" | "redeliver",
    text?: string,
  ) {
    confirming = true;
    const attempt = retryOf;
    retryOf = null;
    if (action === "retry")
      failures = failures.filter(
        (f) => f.questionId !== sender.messages.at(-1)?.id,
      );
    try {
      if (action === "resume") await sender.resumeStream();
      else if (action === "retry")
        await sender.sendMessage(undefined, { body: { retryOf: attempt } });
      else await sender.sendMessage(text ? { text } : undefined);
      window.dispatchEvent(new Event("ai-research"));
      if (sender !== chat || lifetime.signal.aborted) return;
      const question = sender.messages.findLast(
        (message) => message.role === "user",
      );
      // Allow a short window for the final database step without polling
      // indefinitely if the HTTP connection ended during generation.
      for (const delay of [0, 150, 350, 750, 1500]) {
        if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
        if (sender !== chat || lifetime.signal.aborted) return;
        const saved = aiThread.parse(await read(`${api}/${sender.id}`));
        if (sender !== chat) return;
        if (saved.active) continue;
        if (question && !saved.messages.some((m) => m.id === question.id)) {
          if (!draft && text) draft = text;
          issue =
            "Your message wasn’t saved. Reload the chat before sending again.";
          return;
        }
        void showResearch(saved, sender);
        failures = saved.failures;
        retryOf = saved.retryOf;
        sender.messages = saved.messages;
        sender.clearError();
        return;
      }
      issue =
        "Your question was saved. Reload the chat to reconnect to the reply.";
    } catch {
      if (chat !== sender || lifetime.signal.aborted) return;
      if (!draft && text) draft = text;
      issue =
        "Couldn’t confirm the reply. Check your connection and reload this chat.";
    } finally {
      if (chat === sender) confirming = false;
    }
  }

  // Follow new content unless the provider has scrolled up to read history.
  $effect(() => {
    const last = chat?.messages.at(-1);
    const part = last?.parts.findLast((part) => part.type === "text");
    if (part?.type !== "text" || !part.text || !log) return;
    // Leave about three lines of scroll slack as a paragraph wraps.
    const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    if (follow || loading)
      void tick().then(() => {
        if (log) log.scrollTop = log.scrollHeight;
      });
  });
</script>

<section aria-label="Client chat">
  <header>
    <select
      aria-label="Conversation"
      disabled={loading}
      value={chat?.id ?? ""}
      onchange={(event) => {
        draft = "";
        void openThread(event.currentTarget.value);
      }}
    >
      {#if !chat}<option value="">New conversation</option>{/if}
      {#each threads as thread, i (thread.id)}
        <option value={thread.id}>
          Chat {threads.length - i} · {dates.format(new Date(thread.updatedAt))}
        </option>
      {/each}
    </select>
    <button
      class="new"
      disabled={loading || !chat}
      onclick={() => {
        void chat?.stop();
        clearTimeout(timer);
        research = [];
        researchIssue = "";
        chat = undefined;
        draft = "";
        retryOf = null;
        failures = [];
        confirming = false;
        issue = "";
      }}
    >
      <Plus /> New chat
    </button>
  </header>
  <div class="history" bind:this={log} role="log" aria-label="Messages">
    {#if loading}<p>Opening chat…</p>
    {:else if !chat?.messages.length && !issue}
      <div class="empty">
        <h2>Start a conversation</h2>
        <p>Ask about this client’s notes, lab results or changes over time.</p>
      </div>
    {/if}
    {#each chat?.messages ?? [] as message (message.id)}
      <article class:question={message.role === "user"}>
        <strong>{message.role === "user" ? "You" : "Small Talk"}</strong>
        {#each message.parts as part, index (index)}{#if part.type === "text"}<p>
              {part.text}
            </p>{:else if part.type === "data-aiLabs"}<LabEvidence
              {clientId}
              data={part.data}
            />{/if}{/each}
      </article>
      {#each research.filter((job) => job.messageId === message.id) as job (job.id)}<ResearchCard
          {job}
        />{/each}
      {@const replyError = research.find(
        (job) => job.messageId === message.id && job.replyError,
      )?.replyError}
      {#if replyError}<p role="alert">
          Research reply unavailable. {replyError}
        </p>{/if}
      {@const failure = failures.find((item) => item.questionId === message.id)}
      {#if failure}
        <div role="alert" class="failure">
          <strong>Reply interrupted</strong>
          <p>{failure.message}</p>
          {#if retryOf && enabled && message.id === chat?.messages.at(-1)?.id}
            <button
              disabled={busy}
              onclick={() => {
                if (chat) void perform(chat, "retry");
              }}
            >
              Retry reply
            </button>
          {/if}
        </div>
      {/if}
    {/each}
    {#if !busy && research.some((job) => job.replyPending && (job.status === "completed" || job.status === "failed"))}
      <p role="status">Small Talk is reviewing the research…</p>
    {/if}
    {#if chat?.status === "submitted"}<p role="status">Thinking…</p>
    {:else if chat?.status === "streaming" && chat.messages
        .at(-1)
        ?.parts.some((part) => part.type.startsWith("tool-ai"))}
      <p role="status">Checking sources…</p>
    {/if}
  </div>
  {#if researchIssue}<p role="alert">{researchIssue}</p>{/if}
  {#if issue || (chat?.error && !confirming)}
    <div role="alert">
      {issue || "The reply was interrupted."}
      <button onclick={() => void openThread(chat?.id)}>Reload chat</button>
    </div>
  {/if}
  {#if !enabled}<p role="status">
      {admin
        ? "Set AI_GATEWAY_API_KEY in .env.local and restart the dev server to send messages."
        : "Chat is unavailable. Contact your administrator."}
    </p>{/if}
  <form onsubmit={send}>
    <textarea
      aria-label="Message"
      rows="2"
      placeholder="Ask Small Talk…"
      bind:value={draft}
      disabled={!enabled || loading || !!issue}
      onkeydown={(event) => {
        if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
          event.preventDefault();
          event.currentTarget.form?.requestSubmit();
        }
      }}></textarea>
    <button
      aria-label="Send message"
      disabled={!enabled || loading || busy || !draft.trim() || !!issue}
    >
      <ArrowUp />
    </button>
  </form>
  <small>
    Ask for web research on public topics. Keep personal details out of search
    requests. Select an underlined result to check the original PDF.
  </small>
</section>

<style>
  section {
    max-width: 46rem;
    margin: 0 auto;
    display: grid;
    gap: 0.85rem;
    min-width: 0;
  }
  header,
  form,
  button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  header {
    justify-content: space-between;
  }
  select,
  .new {
    font: inherit;
    border: 1px solid var(--line);
    background: var(--surface);
    border-radius: var(--radius);
    padding: 0.5rem 0.7rem;
    min-width: 0;
  }
  .new {
    white-space: nowrap;
    font-weight: 600;
  }
  .new :global(svg) {
    width: 1rem;
    height: 1rem;
  }
  .history {
    height: clamp(13rem, 45dvh, 36rem);
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 1.2rem;
    padding: 0.6rem 0.4rem;
  }
  .empty {
    margin: auto;
    text-align: center;
  }
  h2 {
    font: 550 1.6rem var(--narrow);
    margin-bottom: 0.5rem;
  }
  .empty p,
  small,
  [role="status"] {
    color: var(--muted);
  }
  article {
    max-width: 90%;
    line-height: 1.55;
  }
  article p {
    white-space: pre-wrap;
  }
  strong {
    display: block;
    margin-bottom: 0.25rem;
    font-size: 0.78rem;
  }
  .question {
    align-self: flex-end;
    padding: 0.8rem 1rem;
    border-radius: var(--radius);
    background: var(--selected);
  }
  form {
    background: var(--surface);
    border: 1px solid var(--edge);
    border-radius: var(--radius);
    padding: 0.8rem;
    align-items: flex-end;
  }
  textarea {
    width: 100%;
    resize: vertical;
    border: 0;
    background: transparent;
    min-height: 3rem;
  }
  form button {
    border-radius: 50%;
    color: white;
    background: var(--ink);
    padding: 0.55rem;
  }
  button:disabled {
    opacity: 0.45;
  }
  .failure {
    padding: 0.9rem 1rem;
    background: var(--surface);
    border-left: 3px solid var(--gold);
    border-radius: var(--radius);
  }
  .failure button {
    margin-top: 0.55rem;
  }
  [role="alert"] button {
    text-decoration: underline;
  }
  small {
    text-align: center;
  }
</style>
