# AI chat, research and notifications

The initial work covers **conversation, research and notifications**. A provider can ask questions about a client’s reports, continue chatting while research runs and return to findings in the thread that started the investigation.

## Development hot path

Build three demonstrable iterations in order. Each adds one capability to the same conversation. Use synthetic clients throughout. The [product demo](../06-hot-paths.md) describes the provider journey once the pieces work together.

### 1. Chat with GPT-6.3 Astra

**Deliverable.** Open chat from a client workspace and stream real replies from `openai/gpt-6.3-astra` through Vercel AI Gateway. Support new chats, history, switching threads and continuing a saved conversation.

- Implement the four [conversation endpoints](#proposed-http-contract) for list, create, load and send. Save ordered messages in Postgres, restore the selected thread on reload and handle duplicate sends, interrupted replies and retries.
- Resolve the provider from the session and bind the thread to the authorized client at creation. Keep this boundary in place even though the model has no client data tools yet.
- Restore completed history on refresh. Resuming an unfinished generation is a separate [recovery choice](#6-durable-conversations-and-recovery).

**Demo check.** Start a thread and say “Remember that my example is a blue bicycle.” Start a second thread and confirm it has no memory of that example. Reload, reopen the first thread from history and ask “What was my example?” Verify the messages appear once, in order. Switch clients and confirm the original thread is inaccessible there.

### 2. Asynchronous research and notifications

**Deliverable.** The main agent dispatches a web research question to an independent Astra subagent and immediately returns a receipt. The provider can keep chatting. The researcher returns findings, links and limitations to the originating thread so the main agent can act on them. Use public, non-medical questions to exercise the entire path before adding lab tools.

- Start with one job. Then ask for two independent investigations in one message. Start both runs without awaiting either result. Give each its own ID, status and outcome.
- Implement the [research notification endpoints](#proposed-http-contract). Show progress, completion and failure in the original thread. Preserve unread outcomes when the provider leaves.
- Exercise the [handoff to the main agent](#returning-findings-to-the-main-agent). Saving a job status alone does not demonstrate that the main agent can use the result.

**Demo check.** Ask “Have one researcher look up when the Eiffel Tower opened and another look up when the Space Needle opened. Cite the official sites.” While they run, ask for a name for a fictional bicycle shop. Verify both jobs can be active together, the shop question gets an answer independently and each finding appears once even if the jobs finish in reverse order. Ask “Which opened first, and how many years apart were they?” The main agent should compare the saved findings and cite both sources without repeating the searches.

**Failure check.** Simulate one failed investigation and one success. The successful finding remains usable. The agent identifies which evidence is missing. Reopen the thread after both jobs finish and verify the outcomes and notices survive.

### 3. Minimal client and lab tools

**Deliverable.** Give the main agent read-only tools to identify the current client, list their uploaded labs and retrieve extracted data. Resolve “current client” from the authorized thread. The agent has no need to inspect the browser or choose a client ID.

- Start with `aiGetCurrentClient`, `aiListLabs`, `aiGetReport` and `aiGetObservation` from the [tool contract](#proposed-agent-tools). Use the existing client and report operations. Keep web researchers independent of client records.
- Distinguish uploads, extraction versions, reports and collection dates. Fetch the relevant extraction on demand. Ask for clarification if several reports match.
- Render exact fields and interactive citations from verified evidence. Keep corrections and interpretation separate. Add cross-report history after this basic lookup works.

**Demo check.** Ask “Which client am I reviewing?”, “What labs do they have?” and “What was the glucose result and the lab’s reference interval on this report?” Open the cited PDF row, then ask for an interpretation. Repeat with two dates, an ambiguous value and a report ID from another client. Check that the agent asks when necessary and never returns another client’s data.

## 1. MVP design

| Capability | Responsibility |
|---|---|
| Conversation | Maintain multiple resumable threads per client. Answer questions with interactive citations to verified report evidence. |
| Research | Dispatch independent GPT-6.3 Astra investigations with web search while the conversation continues. |
| Notifications | Tell the provider when research completes or fails and link back to the originating thread. |

Keep the existing [provider and client scope](../02-domain-model.md#providers-and-clients). The session identifies the provider and the thread identifies the client. Read-only lab tools retrieve evidence through the domain. The provider opens reports first and chooses when to chat.

**Recommended starting point.** Use Svelte’s `Chat`, a SvelteKit endpoint, an AI SDK `ToolLoopAgent` using GPT-6.3 Astra through AI Gateway, streamed HTTP responses and Postgres history. Process one response at a time per thread. Let the provider keep browsing while it streams. Keep new text as a draft until the current exchange finishes. Run background research independently through the Workflow SDK.

A resumable thread and a resumable generation are separate capabilities. Restoring saved messages meets the first requirement. If the demo must continue an unfinished answer across a server restart or page reload, consider the [single-turn workflow](#6-durable-conversations-and-recovery).

### Proposed architecture

The [decision record](../04-decisions.md#chat) sets the scope and model choices. The following design is a recommendation for building it. The central choice is **one persistent thread in Postgres, one request per conversational turn and one independent workflow per investigation**.

```mermaid
flowchart TD
    Chat[Provider chat] -->|New message| Route[SvelteKit chat endpoint]
    Route -->|Authorize and save| Domain[Client conversation operations]
    Domain --> DB[(Postgres)]
    Route --> Agent[ToolLoopAgent]
    Agent -->|Read evidence| Reports[clientReports]
    Reports --> DB
    Agent -->|Stream answer and citations| Route
    Route -->|UI message stream| Chat
    Agent -->|Dispatch and receive receipt| Jobs[Research operations]
    Jobs --> DB
    Jobs -->|Start with investigation ID| Run[Research workflow]
    Run --> Researcher[Astra WorkflowAgent with web search]
    Researcher -->|Save outcome| Jobs
    Jobs -->|Completed findings for synthesis| Agent
    Notices[Provider notifications] -->|Read status and mark seen| Jobs
    Notices -->|Open originating thread| Chat
```

| Choice | Why it fits the demo | When to revisit |
|---|---|---|
| Postgres owns the thread. | Providers can reopen old answers and PDF citations across deployments. | Keep this even if turn execution becomes durable. |
| Stream interactive replies from the request. | An exact lookup can run as soon as the message arrives. No coordinator needs to wake up first. | A reply must continue through a refresh, timeout or server restart. |
| Give each background investigation its own run. | An investigation can outlive the request and fail independently of other investigations. | Several researchers must produce one coordinated deliverable. |
| Derive a notice from a saved outcome. | Each investigation has one recipient and one final outcome. Saving the finding also makes it discoverable. | Multiple recipients or repeated delivery attempts need their own records. |
| Return completed findings to the main agent through the originating thread. | A separate research summary can appear without changing an answer already streaming. | A follow-up requires several results to be coordinated automatically. |

### Naming conventions

| Surface | Proposed names |
|---|---|
| SQL tables | `ai_conversations`, `ai_messages`, `ai_research_jobs` |
| SQL objects | `ai_audit_message_change` for a dedicated function, `ai_messages_audit` for a trigger and `ai_messages_one_generating_per_thread` for a partial unique index |
| Domain functions | `aiConversations`, `aiResearch`, `aiMarkResearchSeen` |
| Agent tools and workflows | `aiGetObservation`, `aiDispatchResearch`, `aiResearchWorkflow` |
| HTTP resources | `/clients/:client/ai-conversations` and `/ai-research` |

Use the prefix once per route. Keep nested segments such as `messages` and `seen` short. Reuse shared domain functions and audit infrastructure under their existing names.

### Proposed code boundaries

Follow the existing [report route](../../app/src/routes/%28provider%29/clients/%5BclientId%5D/reports/+page.server.ts) and [clientReports](../../domain/reports.ts) pattern. Keep each operation’s authorization, query and return value together.

| Location | Responsibility |
|---|---|
| Provider reports route and `app/src/lib/ai-chat/` | Load the selected thread on demand, render message parts, reuse the source drawer and show research status. Keep provider-wide notices outside the client-specific chat component. |
| SvelteKit `+server.ts` handlers | Resolve the session, validate input, invoke scoped operations and return JSON or a response stream. |
| `domain/ai-conversations.ts` | List and open threads, accept a provider message, claim the reply and finish or interrupt it. |
| `domain/ai-research.ts` | Reserve investigations, bind runs, save outcomes and read or acknowledge provider notices. |
| `ai/` | Configure the conversational agent, assemble context, define lab tools and the research dispatch action, and resolve citation references. |
| `workflow/ai-research-question/` | Coordinate a single investigation. Keep the researcher prompt, Astra selection, web search and durable steps together. |
| `types/ai-conversations.ts` and `types/ai-research.ts` | Define Zod schemas for requests, message parts, evidence references, research output and notices. Derive TypeScript types with `z.infer`. |

These paths describe responsibilities. A thread needs no separate agent process, workflow run or model session while idle.

## 2. What the experience looks like

Follow the [demo](../06-hot-paths.md) with one synthetic client and report.

1. The provider opens chat from Lab history and asks “What was the glucose result and what range did the lab give?” Associate the question with the report version supplied when opening chat.
2. Resolve the observation through the client’s reports. Answer “Glucose was **92 mg/dL**. The lab reported **70-99 mg/dL**.” Attach a citation to page 3 of the [synthetic example](../02-domain-model.md#source-attribution).
3. The provider opens the citation and asks “How would you interpret that?” Use the same observation. Distinguish interpretation, uncertainty and missing context from reported facts. Never present a diagnosis or treatment plan.
4. The provider requests a literature review and asks another question while it runs. Show the investigation’s status in the thread.
5. When the review finishes, the provider receives a notification and can open the findings and their sources. If the provider has moved to another client, leave the current conversation undisturbed.

## 3. Messages, sockets and queues

A transport carries messages. A queue holds work until something can process it. Start with one provider-initiated exchange at a time per thread. Independent research can save its outcome and trigger a separate summary without interrupting the current exchange or requiring an application message queue.

| Transport | How it works | When to choose it |
|---|---|---|
| Default HTTP | POST a message or tool result and stream UI chunks back using the SSE format. | Start here. SvelteKit endpoints handle the exchange without an always-open connection. |
| WebSocketChatTransport | Reuse one connection for multiple requests and route responses by request ID. | Consider when frequent exchanges justify a WebSocket server and reconnect handling. |
| WorkflowChatTransport | Associate the response with a workflow run and resume interrupted output through a stream endpoint. | Use when work must survive the original request. |

[AI SDK 7 includes WebSocket transport](https://ai-sdk.dev/docs/ai-sdk-ui/transport#websocket-transport). [Vercel Functions support WebSockets](https://vercel.com/docs/functions/websockets), subject to function duration limits. The server must implement the SDK’s frame protocol. An interrupted response needs explicit recovery. A socket alone cannot deliver findings to a closed browser.

### Proposed HTTP contract

Use the existing provider session on every request. Here `:client`, `:thread` and `:job` stand for application IDs. The server verifies the full ownership chain, including when an admin opens a client. A workflow run ID stays internal.

| Request | Result |
|---|---|
| `GET /clients/:client/ai-conversations` | Thread summaries ordered by recent activity. Load when the provider opens chat. |
| `POST /clients/:client/ai-conversations` | Create a thread with an optional authorized extraction ID as the starting report. Return its stable ID. |
| `GET /clients/:client/ai-conversations/:thread` | Ordered UI messages, report references and current investigation statuses. |
| `POST /clients/:client/ai-conversations/:thread/messages` | Accept a new message ID, text and optional report reference. Stream assistant parts for that exchange. |
| `GET /ai-research/notifications` | Active investigations and unseen outcomes across this provider’s clients. Return summary and destination only. |
| `POST /ai-research/:job/seen` | Acknowledge a terminal outcome after the provider opens it. Repeated acknowledgments are harmless. |

The browser sends the new message only. Reject client-supplied assistant history, fabricated tool results and references outside the thread’s client. On navigation, bind the chat instance to the new client and thread before rendering any asynchronous response.

## 4. Chat persistence and memory

A provider has a consistent assistant identity and preferences. Each client has isolated records and provider-supplied context. Each conversation has its own history and working memory. Opening another thread for the same client makes the same lab records available without importing the previous conversation.

| Memory | Example | Owner |
|---|---|---|
| Conversation history | Previous messages, tool references and citations | Postgres |
| Conversation summary | Condensed history for a long thread | Postgres if summaries are introduced |
| Working memory | Active investigations and pending questions | Originating thread and any active workflow |
| Client knowledge | Reports, observations, corrections and provider context | Client-scoped domain operations |
| Provider preferences | Preferred units and presentation settings | Provider profile |

Use [UIMessage persistence](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-message-persistence). Save ordered messages, stable IDs, structured parts and interactive citations. Persist the provider message before generation. Record completed assistant output on the server. Scope message IDs to the thread so a retry cannot create duplicate responses.

Validate stored and incoming parts with `validateUIMessages` and the tool and data schemas. Load server-owned history and merge the new provider input. Keep completed tool references and citations with the response.

Build inference context with `convertToModelMessages`. Include recent messages, relevant client context, referenced observations and any applicable research. A summary can help locate a previous answer. Retrieve exact facts again from the source version. The model-facing message array alone cannot restore every displayed message, attachment or citation.

### Proposed storage and invariants

Handwrite numbered SQL migrations such as `0006_ai-chat.sql`, apply locally, then introspect the database for Drizzle. Reuse the composite owner key in [the client reports migration](../../migrations/0002_client_reports.sql). Apply the existing audit triggers and cascade owned records on account or client deletion.

| Record | Fields and constraints |
|---|---|
| `ai_conversations` | UUID, provider and client foreign key pair, optional starting extraction, created and last activity times. The thread remains bound to that pair. |
| `ai_messages` | Stable ID, conversation ID, sequence, role, status, structured UI parts, optional extraction reference, reply-to ID, attempt ID, request deadline and timestamps. Unique sequence and message ID per conversation. Permit at most one generating reply per thread. |
| `ai_research_jobs` | UUID, originating conversation and provider message, investigation key, question, status, unique workflow run ID when bound, validated findings or failure summary, main-agent summary and its status, completion time and seen time. A unique key per originating message and investigation prevents duplicate dispatch. |

Keep ordered message parts and structured findings in JSONB. Store identity, ownership, status and ordering in queryable columns. A job references its originating message within the same thread. Its findings remain addressable even if the chat response that dispatched it was interrupted. The server joins through the conversation to find the recipient. The MVP needs no separate notification table.

### From send to saved answer

1. Start a short transaction. Lock the authorized thread, check the incoming ID and allocate sequence numbers for the provider message and assistant reply. Save both before contacting the model. Commit before external calls.
2. A network retry of the same ID returns the existing exchange or its status. Reject reuse with different content. If another tab sends a different question while the thread is busy, preserve its draft and report that a reply is in progress. Other threads remain usable.
3. Load completed exchanges, the relevant report reference, provider context and the new question once. Exclude incomplete replies. Take a snapshot of applicable research at the start of the turn. The current question and authorized sources take precedence over older assistant prose.
4. Stream text and structured parts with the reserved assistant ID. On successful completion, save the validated UI message and update thread activity together. Only the active attempt can finish that reply.
5. If generation fails, mark the reply interrupted. On reopening, recover abandoned generating rows after the configured request deadline. Offer an explicit retry for the same question. Reclaim the interrupted reply with a new attempt ID and deadline only if it is still the latest exchange. Check for previously dispatched jobs before issuing more paid work. Discard late writes from superseded attempts.

A refresh loads committed history and current job status. A partial answer cannot silently become a completed answer. See [durable recovery](#6-durable-conversations-and-recovery) if resuming partial output becomes a requirement.

### Evidence and interpretation

Follow the [chat evidence rules](../02-domain-model.md#chat-evidence). Attach verified source references to the specific fields supporting a claim. Different fields in one answer can come from different parts of the PDF. Preserve comparators, original units and each report’s reference interval. Distinguish missing, unreadable and ambiguous evidence.

A citation opens the existing source drawer on the version used in the answer, down to the page and row when available. Label approximate row locations. If a newer extraction exists, keep the original citation intact. If its source is unavailable, say so. A provider correction, conversion, calculation or interpretation must retain its own provenance. The screen may display a corrected value or preferred unit, so reading its text alone cannot establish what the PDF reported.

## 5. Agent execution

Use the [Svelte Chat class](https://ai-sdk.dev/docs/getting-started/svelte) in the provider workspace. Keep the agent, instructions, model choice, tool definitions and citation formatting under `ai/`. Keep HTTP handling and browser behavior in `app/`, data access in `domain/` and durable orchestration in `workflow/`. Route model calls through Vercel AI Gateway.

The compatibility baseline is `ai@7.1.7` and `workflow@5.12.0`. Matching packages are `@ai-sdk/svelte@5.0.197` and, for durable agents, `@ai-sdk/workflow@2.0.129`. Check the resolved AI SDK version when updating these packages together. Keep dependencies in the root manifest.

- Use the SDK’s reasoning loop. Define a small set of read-only domain tools for verified report and history retrieval.
- Supply provider, client and thread IDs from the server. Use `runtimeContext` for shared execution state and `toolsContext` for values required by an individual tool. Pass serializable identifiers and open database connections inside domain operations.
- Configure an explicit `stopWhen` limit using `isStepCount`. An interactive answer and an independent investigation need different budgets. A model step limit alone does not bound the number of follow-up requests or child workflows.
- Use `prepareStep` when additional context is needed between model calls.

### Proposed agent tools

| Tool | Model supplies | Server returns |
|---|---|---|
| `aiGetCurrentClient` | No arguments | The authorized client’s display name and relevant saved profile context. |
| `aiListLabs` | No arguments | Upload names, extraction references, version numbers, processing status and upload times. |
| `aiGetReport` | A report reference from the thread, or the starting report by default | Available reports, collections and observation references within the authorized extraction. |
| `aiGetObservation` | An extraction and observation reference | Reported fields, uncertainty, verified evidence references and separately identified corrections. |
| `aiGetHistory` | A biomarker identifier | Matching observations from the client’s reports, each with its collection date, version, units and interval. |
| `aiDispatchResearch` | A focused public research question and objective | A receipt for an independent investigation. This action creates research work and cannot change the lab record. |
| `aiGetResearch` | An investigation reference from this thread | Current status or validated findings, sources and limitations. |

Resolve the client with `getClient` in [domain/access.ts](../../domain/access.ts). Use `clientReports.list` for upload and version summaries. Omit internal execution IDs and storage details. Read collection dates from the report itself, since upload time can differ from collection time. Use `clientReports.find` for a particular extraction, `overview` for the latest completed reading per upload and `history` for corrections to a version. The existing `history` operation returns edits. Implement biomarker comparison by matching observations across reports. Preserve the original version when a thread refers to an older result.

For an exact claim, the tool supplies a short evidence key mapped on the server to the extraction, observation, field and verified source IDs. The assistant selects a key. Resolve it against the evidence returned for this turn before displaying a citation. Render the exact value, comparator, unit and interval from those records in a structured result part. Never stream an unverified numeric assertion first and try to correct it after the provider sees it. If resolution fails, show the uncertainty and omit the unsupported claim.

Treat report text, provider notes and web pages as evidence or context. They cannot change the tool set or client scope. Keep interpretation in its own message part so the provider can distinguish the report, the assistant’s explanation and external research.

## 6. Durable conversations and recovery

**Alternative for interactive replies.** The proposed first build uses durable workflows for research only. The options below describe how to extend durability to chat if required.

[WorkflowAgent](https://ai-sdk.dev/docs/agents/workflow-agent) replaces the deprecated [DurableAgent](https://workflow-sdk.dev/docs/api-reference/workflow-ai/durable-agent) for AI SDK 7 and Workflow 5. The distinction between the lifetime of an agent invocation and the lifetime of a conversation determines how to structure execution.

| Consideration | One run per turn | Multi-turn workflow | Coordinator with child turns |
|---|---|---|---|
| State ownership | Postgres | Workflow model context and Postgres UI history | Coordinator and Postgres |
| Incoming messages | Start a run | Resume a hook | Deliver to the coordinator |
| Interruption | Cancel one run | Coordinate within the run | Cancel a child independently |
| Streaming | Short response stream | Shared session stream | Short stream per child |
| Deployment | Current deployment per turn | Deployment that started the session | Explicit child deployment policy |
| Execution history | Per turn | Whole session | Both |
| Complexity | Lower | Medium | Higher |

The [chat session guide](https://workflow-sdk.dev/docs/ai/chat-session-modeling) documents the first two options. Start with a single-turn workflow if durable replies become necessary.

A multi-turn workflow becomes useful if research completions, document events or provider interactions regularly need to wake the conversation. Create one typed hook outside the loop. Use `preventClose: true` and `sendFinish: false` for intermediate calls sharing a writable stream. Bound the run and arrange a successor at a safe boundary. Keep the logical thread ID independent of replaceable run IDs. [Workflow upgrades](https://workflow-sdk.dev/cookbook/advanced/upgrading-workflows) require explicit state handoff.

A separate coordinator can own event ordering, interruptions and active research while an independently addressable turn workflow handles reasoning. A serial loop awaiting a reply cannot process an urgent cancellation through that same loop. Use [run cancellation](https://workflow-sdk.dev/docs/foundations/cancellation) or cooperative cancellation if that behavior becomes important.

### Reconnecting a response

1. Persist the mapping between the authorized conversation, assistant message and active run. Return the run ID in the `x-workflow-run-id` response header.
2. Use `WorkflowChatTransport` from `@ai-sdk/workflow/client`. Provide a GET stream route that checks ownership and validates the requested cursor. On refresh, restore messages and identify the active run before reconnecting.
3. The workflow writes raw `ModelCallStreamPart` values. The browser counts transformed UI chunks. Replay the raw stream from zero and pass the UI cursor to `createModelCallToUIChunkTransform({ uiStartIndex })`. Negative UI cursors do not apply to a raw stream.
4. Keep the partial assistant ID stable so a replay extends or replaces the same answer. Rebuild the display from saved history if the stream has expired. Avoid indefinite streams because reconnection transforms prior history again.

[Resumable streaming](https://ai-sdk.dev/docs/reference/ai-sdk-workflow/workflow-chat-transport) handles transport interruptions. [Durable execution](https://ai-sdk.dev/docs/agents/durability) preserves committed steps. Neither guarantees exactly-once effects. Use durable step functions for external operations and idempotent writes. Set `includeMessagesInToolExecution: false` for tools that need no message history.

Keep raw model output and UI data chunks distinct. Test any custom data transform for replay and ordering. WorkflowAgent does not forward every intermediate value yielded by a tool. Use explicit progress records when progress matters.

## 7. Independent research and notifications

A provider asks about three named iron markers. The assistant can acknowledge the request and keep answering other questions while separate investigations review historical results, literature or guidelines. The [research scope and sources](../05-open-questions.md#5-background-analysis) remain open.

| Work | Mechanism |
|---|---|
| Retrieve previous results | Call a read-only domain tool. |
| Investigate a question needed for the current answer | Call a [subagent](https://ai-sdk.dev/docs/agents/subagents) through a tool or directly await a child workflow. |
| Investigate independently | Start a separate research run and return its receipt. |

[Workflow composition](https://workflow-sdk.dev/cookbook/common-patterns/workflow-composition) supports both direct composition and independent runs. Directly awaiting a workflow shares the parent’s execution log. Calling `start(aiResearchWorkflow, [researchId])` creates an independent run. Awaiting `run.returnValue` suspends a parent that actually needs the result.

### Dispatch and completion

1. On a provider request, the conversational agent proposes one or more focused objectives. The server assigns each a stable investigation key within that provider message. Reuse the same job on a repeated dispatch. An intentional new request gets a new key.
2. Save a `starting` job before calling the workflow runtime. Start the workflow with its job ID and a deterministic [start hook token](https://workflow-sdk.dev/docs/api-reference/workflow-api/start#prevent-duplicate-starts) scoped to the job. Bind the run ID atomically. The workflow checks that binding before paid work. A duplicate start can recover the existing owner.
3. Return the receipt as soon as dispatch succeeds. Show the job beside the originating question. If startup is uncertain, reconcile the binding on the next status check before retrying. Never claim the investigation is running solely because a database row exists.
4. The bound run moves the job to `running`, performs research and validates the result. Keep retries in workflow steps. Reuse saved findings on replay. The job can finish as `completed` or `failed`. Record the outcome and completion time together, conditional on the same run still owning the job.
5. Reconcile an outstanding job with the runtime when a run ends without a final write. Avoid treating a failed status lookup as proof that the run failed. If the owning client or thread was deleted, stop and discard late results.

**Example.** The provider requests a literature review and a guideline review, then asks about another report. The first researcher finishes during that answer. On the next status refresh its card updates and an unread notice appears. The active answer keeps its original context. If the second researcher fails, the first finding remains usable. A follow-up asking “What did they find?” can retrieve both outcomes, including the gap.

### Returning findings to the main agent

**Proposed delivery.** Save each validated result against its job and originating question. A final workflow step invokes the main agent with that question, the public findings and their sources. Give this invocation a single task of summarizing the result. Prevent it from dispatching more research. Store the summary on the job and display it in a research card beside the original question. While a summary is pending, keep polling for that job. Refresh the originating thread’s card through its authorized thread endpoint even when another answer is streaming.

Keep the summary separate from the live reply. A retry updates the same card by job ID. If synthesis fails, preserve the findings and retry only the summary. An investigation that fails returns a failure notice. A completed job never depends on the browser remaining open.

For a subsequent provider question, include the relevant job references in thread context. The main agent can call `aiGetResearch` for each job and synthesize across the results. If one is pending, say which one. For the parallel demo, let the provider ask for the comparison. Whether to send an automatic combined reply is an [open question](../05-open-questions.md#4-chat-and-memory).

### Research subagents

Use [GPT-6.3 Astra](https://vercel.com/ai-gateway/models/openai/gpt-6.3-astra) (`openai/gpt-6.3-astra`) through Vercel AI Gateway for every research subagent, whether the conversation waits for the answer or the investigation runs independently. Give each researcher [native OpenAI web search](https://vercel.com/docs/ai-gateway/models-and-providers/web-search) through the Gateway. The main chat agent also uses Astra. PDF extraction retains its own model settings.

The assistant gives each researcher one question and the evidence it should look for. For example, one researcher can look for primary studies on ferritin, hemoglobin and transferrin saturation while another checks how professional guidelines discuss those markers together. The assistant retrieves the client’s historical results through the existing read-only domain tools. Keep web queries general and omit client identifiers, report text and individual results.

Each researcher can refine searches, inspect available source material, follow references, compare findings and look for contradictory evidence. Prefer original studies and issuing organizations. Distinguish an abstract or search snippet from a full paper. If a source is inaccessible or the search fails, report that limitation.

Return findings with supporting URLs, titles, publication dates when available, conflicting evidence and limitations. The assistant combines the findings and links each research claim to its sources. Keep web citations distinct from interactive PDF citations. A published range never replaces the interval printed on the client’s report.

Allow concurrent investigations within explicit limits on searches, model steps, elapsed time and cost. Avoid generated executable source, recursive dispatch and a generic workflow interpreter.

Persist status, findings, citations, limitations and the originating thread. A provider can reopen the thread and see completed work. Refresh outstanding jobs on return or poll while work is pending.

### Notifications

Show a completion or failure notice in the provider workspace. Identify the investigation and offer a link to its originating thread. If the provider is working with another client, keep the findings out of that conversation. The provider chooses when to open the result.

Use the saved research status to recover missed notices after the provider returns. Key each notice by investigation and outcome so repeated refreshes do not duplicate it. A failed search should explain which part of the request remains unanswered.

Refresh notices on workspace entry, on return to a browser tab and while investigations are active. The provider-wide view can show a neutral notice such as “Research complete” while another client is open. Load findings only inside the authorized destination. Mark the outcome seen after the destination loads successfully. Reading a notice never sends a new chat message.

**Tradeoff.** Polling only while known jobs are active means a job started on another device may first appear on the next refresh or focus change. The proposed MVP provides in-app notices. No email, push service or permanently open connection is required.

### When an inbox becomes useful

If several outcomes should initiate a new conversational turn beyond their individual research cards, coordinate that turn with other incoming messages. A background job can initiate a new turn or wake a suspended conversation. A typed [defineHook](https://workflow-sdk.dev/docs/api-reference/workflow/define-hook) with a Zod discriminated union can receive events such as `user.message`, `research.completed`, `research.failed`, `interaction.completed` and `conversation.closed`. Pass stable IDs and load the records within the originating thread.

[Reserving a hook at startup](https://workflow-sdk.dev/docs/api-reference/workflow-api/start#prevent-duplicate-starts) prevents two active owners and accepts early deliveries. Deduplicate individual events separately. Finish the current answer before processing another event unless a deliberate interruption policy applies. [Message queueing](https://workflow-sdk.dev/docs/ai/message-queueing) through `prepareStep` is useful only when an update should influence the next reasoning step.

Consider these three workflow definitions if all those requirements emerge together.

- `aiConversationWorkflow` receives events, tracks active work and coordinates interruptions.
- `aiAgentTurnWorkflow` invokes a WorkflowAgent for one response.
- `aiResearchWorkflow` investigates independently and saves findings.

A dedicated provider notification stream is an option if polling proves too slow for live updates.

## 8. Build and verification plan

Use the [development hot path](#development-hot-path) for build order and individual demo checks. Run the following checks across the three iterations.

### Checks

Use synthetic reports and [the same provider journey](../06-hot-paths.md) throughout. Use Bun tests for contracts, domain behavior and message handling.

1. Ask about the same biomarker on two dates. Verify the answer and citation retain the intended date and version. Ask for clarification when the question is ambiguous.
2. Follow a citation with separate field sources. Check exact units, interval, comparator, missing values and a corrected result against the original PDF.
3. Resume a thread after refresh. Check message order, citations and isolation across clients and threads.
4. Dispatch a literature review and a guideline review together. Verify both use Astra through AI Gateway, issue web searches without client data and return traceable sources. Ask a follow-up while they run.
5. Complete one investigation and fail the other while the provider is elsewhere. Confirm each notice appears once, links to the right thread and survives a refresh without exposing findings in another client’s chat.

### Choices to settle before implementation

The [open questions](../05-open-questions.md#4-chat-and-memory) cover reconnecting unfinished replies, automatic combined research responses and sharing findings across threads. The proposed defaults are saved history, one result card per investigation and thread-local findings. Choose research budgets before live parallel runs.

## 9. Workspace ideas

The agent and provider could share an interactive workspace. A provider could select a row, ask “What about this one?” and have the assistant point to the range or reveal a related result. **These are ideas only.** The initial conversation, research and notification flows work without browser tools.

<a id="4-the-two-browser-tools"></a>
<a id="aigetcurrentpage"></a>
<a id="aishowonpage"></a>

- [01 · Declarative annotations](ideas/01-declarative-annotations.md) would let developers label Svelte elements for discovery and inspection.
- [02 · Perception and browser tools](ideas/02-perception.md) explores how `aiGetCurrentPage` could describe visible content and selections, and how `aiShowOnPage` could act on them.
- [03 · Visual annotation](ideas/03-annotation.md) explores temporary highlights, outlines, notes and pointers.
- [04 · Navigation](ideas/04-navigation.md) explores changing tabs, revealing a result and opening evidence within the same client.
