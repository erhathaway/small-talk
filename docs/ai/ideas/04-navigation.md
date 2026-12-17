# Navigation within a client workspace

**Idea only.** The agent could switch tabs, reveal a section, scroll to a field or open the source drawer in response to a provider request. In the [initial chat plan](../01-plan.md), the provider chooses when to open a citation or return to completed research.

## 1. A guided walkthrough

A longer walkthrough can use the same vocabulary. Open Overview, outline related observations, explain the relationship, reveal a previous result and wait for a question. The provider can dismiss an annotation or take over navigation at any point.

Use the [page snapshot](02-perception.md#aigetcurrentpage) to locate the requested version and target. A registered section can reveal a collapsed result. If an unmounted tab has no registered rows, open the tab first and return a fresh snapshot before targeting an individual field.

## 2. Combined request and response

Accept one structured request for the desired view. The provider can ask for several coordinated effects without a separate model call for each one. The following request opens Lab history and points to the reference range.

```json
{
  "expectedViewRevision": 18,
  "tab": "lab-history",
  "extractionVersionId": "v7",
  "section": "results",
  "reveal": "v7/glucose-1",
  "annotations": [
    {
      "id": "glucose-value",
      "type": "outline",
      "target": "v7/glucose-1/value",
      "durationMs": 8000
    },
    {
      "id": "glucose-range",
      "type": "pointer",
      "target": "v7/glucose-1/referenceRange",
      "text": "The interval printed on this report",
      "durationMs": 12000,
      "fadeMs": 600
    }
  ]
}
```

All presentation changes are optional. A request can open a tab, reveal a section, scroll to a particular field, show PDF evidence or change only the [visual markup](03-annotation.md). Resolve navigation first, wait for the requested view to render, then scroll and position the markup.

- Restrict commands to known tabs and typed targets in the current client. Do not accept arbitrary URLs, JavaScript, CSS selectors or HTML.
- Tie an action to its originating tab instance, client, thread and tool call. Check the expected revision before acting. A provider switching reports takes precedence over a delayed command. Ordinary scrolling should not invalidate an otherwise valid selection.

Return what actually happened. For example, a successful response could be:

```json
{
  "status": "shown",
  "viewRevision": 19,
  "tab": "lab-history",
  "visible": ["v7/glucose-1/value", "v7/glucose-1/referenceRange"],
  "annotations": ["glucose-value", "glucose-range"]
}
```

If the view changed, return `stale_view`. If the target cannot be revealed, return `target_unavailable` with the reason. Report partial completion if navigation succeeded but a field was missing. The agent can inspect the view again or explain what it could not show. Never silently substitute a similar row.

One typed dispatcher can handle both agent requests and ordinary UI actions. Commands express intent and results describe what happened. Svelte’s reactive state communicates the result to participating components. No general-purpose event bus is required.

## 3. How to test the idea

1. Switch from Overview to Lab history, reveal an observation and open the saved PDF evidence. Confirm the version, collection and field remain consistent.
2. Switch reports while the request is in flight. Verify that the old command leaves the new view alone.
3. Remove the requested target or switch clients. Confirm the browser reports the failure without falling back to another observation.
4. Reopen the thread and replay the same tool call ID. Check that navigation occurs at most once.
