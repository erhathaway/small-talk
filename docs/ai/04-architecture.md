# Conversation coordinator architecture

A provider opens one thread for one client. Postgres preserves that thread. A coordinator waits for events and starts one independent workflow for each reply. Research runs separately, so a provider can keep asking questions while the assistant investigates an earlier one.

Start with the [development hot path](01-plan.md#development-hot-path). The [implementation guide](02-implementation.md) shows SDK calls, [limitations](03-limitations.md) lists failure cases and [alternatives](05-alternatives.md) explains the decision.

## Components and state ownership

```mermaid
flowchart TD
    Chat[Provider chat] -->|New message| Route[SvelteKit chat endpoint]
    Route -->|Authorize and save| Domain[Client conversation operations]
    Domain --> DB[(Postgres)]
    Route -->|Deliver reserved attempt| Parent[Conversation coordinator]
    Parent -->|Start child and bind run ID| Agent[Turn workflow with WorkflowAgent]
    Route -->|Attach or reconnect by child ID| Agent
    Agent -->|Commit the answer| Domain
    Agent -->|Read evidence| Reports[clientReports]
    Reports --> DB
    Agent -->|Stream answer and citations| Route
    Route -->|UI message stream| Chat
    Agent -->|Reserve job and bind run| Jobs[Research operations]
    Jobs --> DB
    Agent -->|Start with reserved investigation ID| Run[Research workflow]
    Run --> Researcher[Astra WorkflowAgent with web search]
    Researcher -->|Save outcome| Jobs
    Run -->|Outcome by job ID| Parent
    Jobs -->|Saved findings for later turns| Agent
    Notices[Provider notifications] -->|Read status and mark seen| Jobs
    Notices -->|Open originating thread| Chat
```

| Owner | Responsibility | Lifetime |
|---|---|---|
| Svelte chat and SvelteKit routes | Keep the draft, authorize every request and attach to the selected reply stream. | Browser view and HTTP request |
| Client-scoped domain operations | Reserve ordered messages, verify ownership and commit results. | Postgres thread, messages and research jobs |
| `aiConversationWorkflow` | Receive typed events, check ownership, dispatch a reply and resume listening. No model call. | From first delivery until closure or replacement |
| `aiAgentTurnWorkflow` | Load a context snapshot, run the main `WorkflowAgent` through AI Gateway and persist the answer. | One reply attempt, even if the reader disconnects |
| `aiResearchWorkflow` | Run a separate web researcher, save evidence, report the outcome and invoke the main model for a restricted summary. | One investigation, independent of the initiating reply |

Keep the **thread ID** stable. The **coordinator run ID** identifies the current inbox owner. A **message ID** identifies a saved question or reply. An **attempt ID** distinguishes an explicit retry of a reply from a network resend. The **child run ID** identifies the stream for that attempt. A **job ID** ties research to its original question even if a later attempt answers it. See the [storage invariants](01-plan.md#proposed-storage-and-invariants).

## Will it feel like one assistant?

Yes, provided each child receives the right context. A workflow ID alone conveys no memory. The thread owns the assistant identity, instructions, ordered exchanges, provider context, references to evidence and outstanding research. Each turn loads the relevant subset afresh. A second thread for the same client can access the same authorized reports while keeping its conversation private.

| Moment | Provider experience | What must survive |
|---|---|---|
| Ask when two landmarks opened | One assistant acknowledges two searches. | Original question and two independent job IDs |
| Ask for a bicycle shop name | The assistant answers immediately while research continues. | A new turn in the same thread |
| A search finishes mid-answer | A card updates beside the earlier question. | Findings tied to the right job, unchanged active answer |
| Close the tab and return | The same messages and sources are available. | Committed UI parts, links and unread outcomes |
| Ask “Which opened first?” | The assistant compares both results without repeating the searches. | Original intent, intervening turns and retrieved evidence |

A context limit can still exclude an older exchange. Use summaries to find relevant messages and retrieve original evidence for exact claims. An assistant's prior answer cannot establish a lab value. If a referenced field is unreadable or a researcher failed, explain the gap.

## Inbox contract

Use one server-owned hook token per thread. Reserve it when starting the coordinator. A message can arrive before the loop opens the hook. On a duplicate start, deliver to the existing owner. The [coordinator example](02-implementation.md#conversation-coordinator) shows the first event. Extend its Zod schema in iteration two and infer the event union.

| Event | Payload besides type | Check before acting | Effect of redelivery |
|---|---|---|---|
| `user.message` | `attemptId` | The attempt belongs to this thread and still owns the pending reply. | Reuse the bound child or completed answer. |
| `research.completed` | `jobId` | The originating question belongs to this thread and the saved job succeeded. | Reuse the finding and card. |
| `research.failed` | `jobId` | The job belongs to this thread and has a committed failure. | Keep one failure notice and preserve other findings. |

The endpoint derives the provider and client from authorized records. Steps recheck those records before work and writes. An event carries a reference. Its payload cannot supply a new client, instructions or findings. Keep message order in the database transaction, dispatch order in the coordinator and visible research order tied to the originating question.

## First answer and follow-up

```mermaid
sequenceDiagram
    participant UI as Provider
    participant API as SvelteKit
    participant DB as Domain and Postgres
    participant C as Coordinator
    participant T as Turn child
    UI->>API: Send question with stable message ID
    API->>DB: Authorize and reserve question, reply and attempt
    DB-->>API: Committed attempt ID
    API->>C: Start or reuse inbox and deliver user.message
    C->>DB: Verify current owner and pending attempt
    C->>T: Start child with attempt ID
    C->>DB: Bind child run ID
    Note over C: Resume listening immediately
    T->>DB: Verify binding and load thread snapshot
    API->>DB: Read bound child and reserved reply
    API->>T: Attach to child stream
    T-->>API: Reply parts
    API-->>UI: UI chunks with stable reply ID
    T->>DB: Commit completed answer if still owner
```

The child can reach its first step before the parent binds it. Either may bind the same run once. Reject a competing run before paid work. The endpoint waits briefly for the binding outside the transaction. If it times out, reload thread status and attach when ready. A timeout alone never creates a new attempt.

A follow-up uses the same path with a new message ID. One reply may be active per thread. Keep another question as a draft while it streams. If two tabs race, the thread lock and unique constraint protect the reservation. Other threads remain available.

## Research during another answer

```mermaid
sequenceDiagram
    participant A as First turn
    participant R as Research workflow
    participant DB as Domain and Postgres
    participant C as Coordinator
    participant B as Next turn
    participant UI as Provider
    A->>DB: Reserve one job per objective
    A->>R: Start independent run per job
    A-->>UI: Return receipts and finish reply
    UI->>C: Send next question through endpoint
    C->>B: Start new child
    par Independent answer
        B-->>UI: Stream answer from fixed snapshot
    and Research outcome
        R->>DB: Save findings or failure
        R->>C: Signal terminal event by job ID
        C->>DB: Reconcile originating job
        opt Successful research
            R->>DB: Save restricted main-agent summary
        end
        UI->>DB: Poll through authorized notification endpoint
        DB-->>UI: One notice per job outcome
    end
```

The tool waits only for admission. A researcher can outlive its initiating turn. A failed hook delivery can be retried from the committed job independently of summary generation. Polling recovers the card even when no browser was connected. Reading a notice changes only its seen state. A different client’s workspace receives a neutral link to the originating thread.

The coordinator records receipt on the job after verifying its outcome. A successful hook send, a coordinator acknowledgment and a provider opening the card are three separate events. On recovery, replay unacknowledged outcomes even if the provider has seen them.

The coordinator never waits for a child's final return value. The main agent can retrieve both saved jobs on a later comparison question. Automatic combined replies remain an [open product choice](../05-open-questions.md#4-chat-and-memory).

## Reconnection and interruption

```mermaid
sequenceDiagram
    participant UI as Reopened thread
    participant API as SvelteKit
    participant DB as Domain and Postgres
    participant T as Bound child
    UI->>API: Load thread
    API->>DB: Authorize and read history and attempt
    alt Completed
        API-->>UI: Saved messages and citations
    else Child bound and running
        API->>T: Read retained stream
        API-->>UI: Resume same reply ID
    else Pending binding
        API->>DB: Reconcile dispatch for same attempt
        API-->>UI: Pending status until binding or failure
    else Confirmed failure or cancellation
        API->>DB: Mark current attempt interrupted
        API-->>UI: Offer retry for latest exchange
    end
```

A fresh page rebuilds from saved history and replays the active reply from zero. A live reconnect with matching parser state can skip delivered UI chunks. Follow the [cursor rules](01-plan.md#reconnecting-a-response) and [verified evidence stream](02-implementation.md#evidence-before-display) for lab answers.

A disconnect only detaches the reader. If a provider stop control is added, authorize the request, conditionally invalidate the active attempt and cancel that child. A completion already committed wins the race. Keep the parent and independent research alive. Retry the latest interrupted exchange with the existing question and reply IDs, a fresh attempt and checks for previously reserved research.

## Recovery and deployment handoff

| Failure boundary | Recovery |
|---|---|
| Reservation committed before delivery | On reopening, reconcile pending dispatch and redeliver the same attempt if needed. |
| Start admitted before binding | Recover the existing run through its start token or first-step binding. Reconcile uncertain admission before another start. |
| Stream ended before the final write was confirmed | Read committed state and runtime status. A lookup failure leaves the outcome unknown. |
| Coordinator ended with a live child | Reattach to the existing child. The replacement coordinator reads the binding before deciding what to dispatch. |
| Thread or client deleted | End coordination, cancel outstanding work where possible and discard late writes. Never recreate the thread. |

```mermaid
sequenceDiagram
    participant Old as Current coordinator
    participant DB as Domain and Postgres
    participant New as Successor
    participant API as Event sender
    Old->>DB: Preserve pending attempts and bound runs
    Old->>Old: End at safe boundary and release inbox
    API->>New: Start or find owner for same thread token
    New->>DB: Replace confirmed former owner conditionally
    New->>DB: Reconcile attempts and research outcomes
    API->>New: Redeliver outstanding event by stable ID
```

Use a bounded coordinator lifetime. Prefer a quiet boundary for [workflow upgrades](https://workflow-sdk.dev/cookbook/advanced/upgrading-workflows). During a gap, the committed attempt or job remains recoverable. A stale parent cannot overwrite its successor's ownership. Keep children on the parent deployment by default. Opt into a newer deployment only while the workflow path, name, inputs and outputs remain compatible. Validate replacement by continuing the same conversation and checking for duplicate replies and investigations.
