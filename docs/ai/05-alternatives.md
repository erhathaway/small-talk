# Conversation workflow alternatives

**Decision.** Choose [a persistent coordinator with independent child turns](04-architecture.md). Compare the same provider journey across all three designs. Two searches are running, a new question arrives and a search finishes while the answer streams.

## Three ways to run a conversation

All three designs can use `WorkflowAgent` from the first reply. They differ in who receives the next event and how much execution history belongs to one run.

1. **One workflow per turn.** The endpoint loads history and launches a reply directly. Each request has a natural stream and cancellation target. This is the smallest design for ordinary chat. Adding unsolicited research follow-ups leaves the application responsible for deciding whose turn comes next.
2. **One multi-turn workflow.** A single run waits on a reusable hook, invokes the agent inside its loop and retains model history between messages. User messages and backend events share an inbox and one trace. A shared stream needs explicit turn boundaries. Intermediate calls keep it open with `preventClose: true` and `sendFinish: false`. Stopping one answer requires care because cancelling the whole run ends the session.
3. **Coordinator with child turns (selected).** A deterministic TypeScript loop receives events and dispatches independently addressable replies. Each child has its own execution history, stream and cancellation target. The parent can handle research outcomes during a reply. The parent makes no model call. It has to track which child owns each reply and recover when either side fails.

| Question | Direct turn | Multi-turn session | Coordinator with child turns |
|---|---|---|---|
| Where does the next turn get context? | Application history | Workflow model history | Authorized snapshot from Postgres |
| What receives a provider message? | New run | Session hook | Coordinator hook |
| How much output can reconnect replay? | One reply | Session so far | One reply |
| What does cancelling the answering run stop? | One reply | Entire session | One reply |
| Which deployment runs the next reply? | Current endpoint deployment | Session deployment | Parent deployment by default, latest by explicit choice |
| Where do we trace a conversation? | Join turns by thread | One run | Parent events plus linked child runs |
| Main engineering cost | Ordering independent events | Long-lived stream and session lifecycle | Dispatch, correlation and recovery |

**Why choose the third?** Asynchronous research is part of the core experience. A provider can ask a second question while two researchers finish in either order. A short reply stream keeps reconnection local to that answer. A shared inbox gives us a place to handle outcomes, future interruptions and follow-ups. Direct turns can also support research cards. If dispatch latency dominates a short exchange, measure that cost against the value of coordinating events.

## What Vercel and the community show

- The [Workflow SDK chat session guide](https://workflow-sdk.dev/docs/ai/chat-session-modeling) presents two chat recipes. It highlights multi-turn for new durable sessions with backend events and single-turn for applications that already manage history. Both use `WorkflowAgent`. Vercel's [flight booking example](https://github.com/vercel/workflow-examples/blob/main/flight-booking-app/workflows/chat/index.ts) illustrates the session loop. Follow the current guide for SDK calls.
- [Workflow composition](https://workflow-sdk.dev/cookbook/common-patterns/workflow-composition) supplies the building blocks for the third design. Calling a workflow inline shares the parent's history. Starting an independent child gives it a separate run ID and lifetime. Small Talk combines these documented primitives into its own chat design.
- An [Eve engineering discussion](https://github.com/vercel/eve/issues/512) describes a session driver pinned to a deployment that dispatches child turns on the latest deployment. It also describes how complicated delivery hooks, interruption handling and state transfer can become. This is a concrete precedent for the coordinator, with different agent internals. It does not establish a required Vercel architecture or a dependency on Eve.
- A [community report about chat replay](https://github.com/vercel/workflow/issues/1820) describes slow restoration even for individual turns using the earlier DurableAgent. It is an anecdote about that implementation. The current guide independently documents the cost of transforming earlier stream output on reconnect. Test this behavior locally before drawing conclusions about latency.

Both session loops and coordinators have public examples. These sources do not establish which is more common or faster for Small Talk.

## Execution examples

The TypeScript sketches isolate the decision about where to run an answer. Each is a standalone example. Declared functions stand for application operations, including authorization, database steps and SDK stream handling. See the [implementation guide](02-implementation.md) for the selected pattern's concrete calls and retry handling.

### 1. Direct turn workflow

```mermaid
flowchart LR
    API[Endpoint] --> A[Reply A]
    API --> B[Reply B]
    A --> R[Researchers]
    R --> DB[(Postgres)]
    DB --> B
    B --> UI[Reply stream]
```

```ts
// The endpoint launches a reply after reserving the exchange.
import { start } from "workflow/api";

declare function aiAgentTurnWorkflow(attemptId: string): Promise<void>;
declare function aiBindTurn(attemptId: string, runId: string): Promise<void>;

export async function aiSend(attemptId: string) {
  const run = await start(aiAgentTurnWorkflow, [attemptId], {
    hook: { token: `ai-turn:${attemptId}` },
  });
  await aiBindTurn(attemptId, run.runId);
  return run.runId;
}
```

**When research finishes.** The researcher saves its result. The UI can show a card while reply B streams. A later question reads the saved jobs. A proactive follow-up requires an application operation that decides whether a new reply can start while another one is active.

**Reason to reconsider.** Choose this if saved cards and provider-initiated follow-ups cover the product and measurements show that coordinator dispatch adds substantial delay. Measure send-to-first-token time with the same model and context. This design retains durable turns and asynchronous research with fewer moving parts.

### 2. Multi-turn session workflow

```mermaid
flowchart LR
    API[Endpoint] --> H[Session hook]
    R[Researchers] --> H
    H --> L[Session loop]
    L --> A[Agent call]
    A --> S[Shared stream]
    A --> L
```

```ts
// The session keeps model history and awaits each answer inside its loop.
import { defineHook } from "workflow";
import type { ModelMessage } from "ai";
import { z } from "zod";

const aiEvent = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("user.message"), attemptId: z.uuid() }),
  z.strictObject({ type: z.literal("research.completed"), jobId: z.uuid() }),
]);
type AiEvent = z.infer<typeof aiEvent>;
declare function aiLoadHistory(threadId: string): Promise<ModelMessage[]>;
declare function aiApplyEvent(threadId: string, event: AiEvent, history: ModelMessage[]): Promise<ModelMessage[]>;

export async function aiSession(threadId: string) {
  "use workflow";
  const inbox = defineHook({ schema: aiEvent }).create({ token: `ai-conversation:${threadId}` });
  let history = await aiLoadHistory(threadId);
  for await (const event of inbox) {
    history = await aiApplyEvent(threadId, event, history);
  }
}
```

**When research finishes.** The workflow receives the event while reply B is generating. This serial loop processes it after the current call returns. Here `aiApplyEvent` runs the agent for a question or incorporates a verified job reference for a future question. UI history and citations still need application storage. A single session trace makes it easy to follow the sequence.

**Reason to reconsider.** Choose this if sessions are short and bounded, a single trace matters most and waiting until the next turn to process incoming events is acceptable. Test replay after several long replies and check what happens when the provider wants to stop just one answer.

### 3. Coordinator with child turns

```mermaid
flowchart LR
    API[Endpoint] --> C[Coordinator inbox]
    C --> A[Reply A]
    C --> B[Reply B]
    A --> R[Researchers]
    R --> C
    A --> SA[Stream A]
    B --> SB[Stream B]
```

```ts
// The coordinator waits for child admission and keeps listening during generation.
import { defineHook } from "workflow";
import { z } from "zod";

const aiEvent = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("user.message"), attemptId: z.uuid() }),
  z.strictObject({ type: z.literal("research.completed"), jobId: z.uuid() }),
  z.strictObject({ type: z.literal("research.failed"), jobId: z.uuid() }),
]);
type AiEvent = z.infer<typeof aiEvent>;
declare function aiDispatchPendingTurn(threadId: string, attemptId: string): Promise<void>;
declare function aiReconcileJob(threadId: string, jobId: string): Promise<void>;

export async function aiConversationWorkflow(threadId: string) {
  "use workflow";
  const inbox = defineHook({ schema: aiEvent }).create({ token: `ai-conversation:${threadId}` });
  for await (const event of inbox) {
    if (event.type === "user.message") {
      await aiDispatchPendingTurn(threadId, event.attemptId);
    } else {
      await aiReconcileJob(threadId, event.jobId);
    }
  }
}
```

**When research finishes.** The coordinator reconciles the job while reply B continues with its original snapshot. The card belongs beside question A. The next question can refer to either finding. The provider can reconnect to B without replaying A.

**What would change the decision?** Check the parent dispatch time, duplicate delivery, failure after admission and recovery after a deployment change during the [first increments](01-plan.md#development-hot-path). If the parent only forwards requests, compare direct dispatch. If maintaining separate child bindings proves more costly than replaying short sessions, compare the single session loop. Keep the same thread IDs, saved UI messages and evidence rules across experiments.
