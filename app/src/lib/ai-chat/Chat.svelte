<script lang="ts">
  // Mount once per client. A thread switch detaches the old stream reader
  // while its child workflow continues saving the reply on the server.
  import { invalidate } from "$app/navigation";
  import { onMount, tick, untrack } from "svelte";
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
  import ChatWelcome from "./ChatWelcome.svelte";
  import Sparkles from "@lucide/svelte/icons/sparkles";
  import History from "@lucide/svelte/icons/history";
  import NewChat from "@lucide/svelte/icons/square-pen";
  import Expand from "@lucide/svelte/icons/maximize-2";
  import Shrink from "@lucide/svelte/icons/minimize-2";
  import Down from "@lucide/svelte/icons/chevron-down";

  let {
    clientId,
    name,
    visible,
    wide,
    resize,
    minimize,
    extractionId,
    enabled,
    admin,
  }: {
    clientId: string;
    name: string;
    visible: boolean;
    wide: boolean;
    resize: () => void;
    minimize: () => void;
    extractionId?: string;
    enabled: boolean;
    admin: boolean;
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
  let input: HTMLTextAreaElement;
  let started = false;
  let selection = 0;
  const drafts = new Map<string, string>();

  // The launcher resumes the current reader. A history row selects a saved
  // thread, and New chat opens a blank composer without creating a record.
  export function reveal(id?: string | null) {
    if (!started || (id !== undefined && id !== chat?.id)) {
      started = true;
      drafts.set(chat?.id ?? "", draft);
      draft = drafts.get(id ?? "") ?? "";
      void openThread(id);
    } else if (!loading && matchMedia("(pointer: fine)").matches) {
      input?.focus({ preventScroll: true });
    }
  }
  function choose(text: string) {
    draft = text;
    input?.focus({ preventScroll: true });
  }
  // A completed research job can stop polling while chat is minimized.
  $effect(() => {
    if (visible)
      untrack(() => {
        if (chat && research.length) void refreshResearch(chat);
      });
  });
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
    function onFocus() {
      if (visible && chat && research.length) void refreshResearch(chat);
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
      void invalidate("ai:history");
      failures = thread.failures;
      retryOf = thread.retryOf;
    }
    const unseen = research.filter(
      (job) => !job.seen && ["completed", "failed"].includes(job.status),
    );
    if (visible && unseen.length && !document.hidden) {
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

  // A slower history request must not replace a more recent selection.
  async function openThread(id?: string | null, ticket = ++selection) {
    loading = true;
    issue = "";
    try {
      await chat?.stop();
      if (ticket !== selection) return;
      clearTimeout(timer);
      research = [];
      researchIssue = "";
      chat = undefined;
      retryOf = null;
      failures = [];
      confirming = false;
      const list = aiThreadList.parse(await read(api));
      if (ticket !== selection) return;
      threads = list;
      if (id === null) return;
      const chosen = id ?? threads[0]?.id;
      if (!chosen) return;
      if (!threads.some((item) => item.id === chosen))
        throw new Error("Conversation unavailable");
      const thread = aiThread.parse(await read(`${api}/${chosen}`));
      if (ticket !== selection) return;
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
      if (ticket === selection) issue = "Could not open this chat.";
    } finally {
      if (ticket !== selection) return;
      loading = false;
      await tick();
      if (log) log.scrollTop = log.scrollHeight;
      if (
        visible &&
        document.activeElement?.id === "client-chat" &&
        matchMedia("(pointer: fine)").matches
      )
        input?.focus({ preventScroll: true });
    }
  }

  async function send(event: SubmitEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy || loading || !enabled) return;
    if (!chat) {
      loading = true;
      const current = ++selection;
      try {
        const { id } = aiThreadId.parse(await read(api, "POST"));
        if (current !== selection) return;
        await openThread(id, current);
        if (current !== selection) return;
        if (chat) drafts.delete("");
      } catch {
        if (current !== selection) return;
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
      if (!lifetime.signal.aborted) void invalidate("ai:history");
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
    <div class="avatar"><Sparkles /></div>
    <div class="identity">
      <h2>Small Talk</h2>
      <span title={name}>{name}</span>
    </div>
    <div class="actions">
      <label
        class="history-picker"
        title="Chat history"
        class:disabled={loading || !threads.length}
      >
        <History />
        <select
          aria-label="Conversation"
          disabled={loading || !threads.length}
          value={chat?.id ?? ""}
          onchange={(event) => reveal(event.currentTarget.value)}
        >
          {#if !chat}<option value="">New conversation</option>{/if}
          {#each threads as thread, i (thread.id)}
            <option value={thread.id}>
              {thread.title || "Chat " + (threads.length - i)} · {dates.format(
                new Date(thread.updatedAt),
              )}
            </option>
          {/each}
        </select>
      </label>
      <button
        title="New chat"
        aria-label="New chat"
        disabled={loading || !chat}
        onclick={() => reveal(null)}
      >
        <NewChat />
      </button>
      <button
        class="resize"
        aria-label={wide ? "Shrink chat" : "Expand chat"}
        title={wide ? "Shrink chat" : "Expand chat"}
        onclick={resize}
      >
        {#if wide}<Shrink />{:else}<Expand />{/if}
      </button>
      <button
        title="Minimize chat"
        aria-label="Minimize chat"
        onclick={minimize}
      >
        <Down />
      </button>
    </div>
  </header>
  <div class="history" bind:this={log} role="log" aria-label="Messages">
    {#if loading}<p>Opening chat…</p>
    {:else if !chat?.messages.length && !issue}
      <ChatWelcome hasReport={!!extractionId} {choose} {enabled} />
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
      bind:this={input}
      aria-label="Message"
      rows="1"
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
  <small> Check AI answers against the original reports. </small>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow-wrap: anywhere;
    height: 100%;
  }
  header,
  form,
  .actions,
  button,
  .avatar,
  .history-picker {
    display: flex;
    align-items: center;
  }
  header {
    gap: 0.7rem;
    flex: none;
    border-bottom: 1px solid #ddd6cd;
    padding: 0.95rem 0.86rem 0.95rem 1.16rem;
    background: var(--surface);
  }
  .avatar {
    width: 2.55rem;
    height: 2.55rem;
    border-radius: 50%;
    justify-content: center;
    flex: none;
    background: var(--lemon);
  }
  .avatar :global(svg) {
    width: 1.32rem;
    height: 1.32rem;
  }
  .identity {
    min-width: 0;
  }
  .identity span {
    display: block;
    color: var(--muted);
    font-size: 0.87em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 0.1rem;
  }
  h2 {
    font-size: 1.12em;
    font-weight: 680;
    line-height: 1.2;
  }
  .actions {
    margin-left: auto;
    gap: 0.08rem;
  }
  .actions button,
  .history-picker {
    width: 2.26rem;
    height: 2.26rem;
    justify-content: center;
    position: relative;
    border-radius: 50%;
  }
  .actions :global(svg) {
    width: 1.2rem;
    height: 1.2rem;
  }
  .actions button:enabled:hover,
  .history-picker:not(.disabled):hover {
    background: var(--canvas);
  }
  select {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
  }
  .history-picker:focus-within {
    outline: 3px solid #785600;
  }
  .history {
    flex: 1;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    display: flex;
    flex-direction: column;
    gap: 1.12rem;
    padding: 1.25rem;
  }
  .history > :global(*) {
    flex-shrink: 0;
  }
  article {
    line-height: 1.55;
    max-width: 100%;
  }
  article p {
    white-space: pre-wrap;
  }
  strong {
    display: block;
    font-size: 0.86em;
    margin-bottom: 0.28rem;
    font-weight: 650;
  }
  .question {
    background: var(--selected);
    border-radius: 1rem 1rem 0.28rem 1rem;
    max-width: 88%;
    padding: 0.7rem 0.95rem;
    align-self: flex-end;
  }
  .question strong {
    display: none;
  }
  form {
    gap: 0.7rem;
    flex: none;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 1.12rem;
    padding: 0.7rem;
    box-shadow: 0 2px 6px #35280c08;
    align-items: flex-end;
    margin: 0 1rem;
  }
  form:focus-within {
    border-color: #a5872e;
    box-shadow: 0 0 0 3px #edc34538;
  }
  textarea {
    padding: 0.52rem 0.22rem;
    min-width: 0;
    flex: 1;
    line-height: 1.42;
    resize: none;
    field-sizing: content;
    background: transparent;
    border: 0;
    outline: none;
    min-height: 2.4rem;
    max-height: min(8rem, 22dvh);
  }
  form button {
    justify-content: center;
    flex: none;
    width: 2.42rem;
    height: 2.42rem;
    border-radius: 50%;
    color: var(--lemon);
    background: var(--ink);
  }
  form button :global(svg) {
    width: 1.28rem;
    height: 1.28rem;
    stroke-width: 2.2;
  }
  .disabled,
  .actions button:disabled {
    opacity: 0.4;
  }
  form button:disabled {
    background: #eeeae3;
    color: #79746c;
  }
  form button:enabled:hover {
    background: #393631;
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
  section > [role="alert"],
  section > [role="status"] {
    margin: 0 1rem 0.6rem;
    max-height: 24%;
    overflow: auto;
  }
  small,
  [role="status"] {
    color: var(--muted);
    font-size: 0.87em;
  }
  small {
    font-size: 0.79em;
    text-align: center;
    padding: 0.75rem 0.5rem 0.95rem;
  }
  @media (max-width: 600px) {
    .resize {
      display: none;
    }
    .actions button,
    .history-picker {
      width: 2.55rem;
      height: 2.55rem;
    }
    textarea {
      font-size: 16px;
    }
    header {
      padding: 0.75rem;
    }
  }
  @media (max-height: 450px) {
    small {
      display: none;
    }
    form {
      margin-bottom: 0.55rem;
    }
  }
</style>
