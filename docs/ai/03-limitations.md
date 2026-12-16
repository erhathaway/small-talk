# AI chat limitations

Small Talk uses **a persistent conversation coordinator with a separate workflow for each reply**. The provider can keep talking to one assistant while independent researchers work. The cost is an extra dispatch before the first token and more ways for a message to get stuck between the database and the workflow runtime.

See the [coordinator architecture](04-architecture.md) for state ownership and the [alternatives](05-alternatives.md) for the tradeoffs. See the [development hot path](01-plan.md#development-hot-path) for the order in which to validate these assumptions and the [implementation guide](02-implementation.md) for the SDK boundaries.

## Limits to exercise on the hot path

### Conversation

- **One active reply per thread.** Keep a second question as a draft. Another tab must reconcile a busy thread. A failed connection can leave the child running. Stopping a browser reader only detaches that reader.
- **Extra time before streaming.** Measure acceptance, coordinator dispatch, child binding and first visible token separately. Check both the first message and a follow-up. Never send the coordinator ID to the reply transport.
- **Partial failure.** A database commit, hook delivery and child start are separate operations. Reuse the reserved attempt, reconcile any existing run and reject stale writes. A start token protects admission while held. It cannot deduplicate a later replay after release.
- **Parent lifetime.** The coordinator accumulates events and stays on its deployment. Use a bounded lifetime and [explicit handoff](https://workflow-sdk.dev/cookbook/advanced/upgrading-workflows). Keep thread identity stable across replacement. Only opt into newer child deployments with compatible inputs, outputs and workflow paths.
- **Interruption.** A parent waiting synchronously for a child's final result cannot respond to an urgent stop through that loop. Return to the inbox after dispatch. Independent cancellation is possible, but a provider stop control needs its own delivery and late-write checks. Cancelling a parent requires an explicit policy for outstanding children.
- **Recovery.** Restore completed messages from Postgres. Replay only the active child's stream. A long individual reply can still be expensive to replay. A lost stream cannot reconstruct missing UI metadata. Test a reload during generation and a duplicate send before adding research.

### Research and notifications

- Each job has a separate card. Automatic research replies appear as complete messages after any active answer finishes. A useful interim update can cost an additional model call even if a second result arrives before publication.
- Results can arrive twice, out of order or after a client switch. Load by originating thread and job ID. Preserve successful findings when a sibling or summary fails. Keep private client details out of public search objectives.
- Polling on entry, focus and while work is pending can delay notices from another device. A closed browser sees them on return. No push or email delivery is required. A socket cannot replace stored outcomes.
- Bound parallelism, steps, search spending and elapsed time before live fan-out. A web link alone does not verify a claim. Check the source, disclose gaps and keep web findings distinct from the PDF.

### Client and lab tools

- The client profile stores one free-text provider note. It has no separate title or consultation timestamp. The assistant cannot infer an intervention date from when a note was saved.
- Observation lookup uses printed name substrings. Comparison groups use the same printed name and check available laboratory, specimen and method information. Missing metadata limits how confidently a match can be established. Cross-lab aliases and assay-specific conversions require validated mappings. The built-in conversions cover selected mass concentrations.
- PDF review uses the saved page image. When exact boundaries are unavailable, inspection can expand to an approximate row or the entire page. Visual inspection does not amend an extraction.
- The public objective check rejects recognizable identifiers, copied context and common measurement formats. Free text can still reveal sensitive combinations of details. Use synthetic profiles, notes and reports only.

The [Step 3 plan](06-step-3-plan.md) assumes full notes fit in the model context. Biomarker mapping and unit conversion choices constrain cross-report comparisons. The active client comes from the authorized thread. Tools have read-only access to that client's reports. The assistant cannot inspect the visible page, navigate or annotate it. Those [workspace ideas](01-plan.md#9-workspace-ideas) remain separate. Validate citations against the original extraction version, including ambiguous fields, corrections and repeated biomarkers. The [internal demo limitations](../03-limitations.md) apply throughout.
