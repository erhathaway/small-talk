# Visual annotation

**Idea only.** The assistant could point to a particular value, outline a group of results or attach a short explanation to a reference range. The [initial chat plan](../01-plan.md) uses interactive citations. The provider can already follow the cited evidence without giving the agent control of the page.

[Declarative annotations](01-declarative-annotations.md) are the labels developers put on Svelte elements. Visual annotations are temporary marks the provider sees. [Perception](02-perception.md) identifies the relevant targets. [Navigation](04-navigation.md) can reveal a target before the browser draws on it.

## 1. What the provider sees

A provider asks “Show me the range for this glucose result.” Outline the value **92 mg/dL** and point to the printed interval **70-99 mg/dL** in the [synthetic example](../../02-domain-model.md#source-attribution). Keep the exact field citation available after the marks fade.

| Mark | Purpose |
|---|---|
| Highlight or outline | Emphasize a row or a single field. |
| Pointer or visual cursor | Direct attention to the range while the answer streams. |
| Tooltip | Anchor a short explanation to a specific field. |
| Connecting line or arrow | Relate two visible observations from different collections. |

## 2. Proposed markup

Use the optional `annotations` field of `aiShowOnPage`. The same request can include [navigation and a reveal target](04-navigation.md#2-combined-request-and-response).

```json
{
  "expectedViewRevision": 18,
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

The example durations illustrate a brief outline and a longer note. The browser manages timers without another model invocation.

- Support highlight, outline, tooltip, arrow and a visual cursor. The cursor is an overlay. The provider retains control of the real pointer and keyboard focus.
- Add or update an annotation by ID. Remove named annotations with `removeIds` or dismiss the current group with `clearGroup`. Allow local dismissal, respect reduced motion and keep information accessible without color or animation.
- Anchor marks to the registered elements. Reposition on resize or scroll. Remove orphaned markup when a target unmounts.
- Keep temporary effects out of saved answers. Reopening a thread restores its citations without replaying pointers or restarting timers.

## 3. How to test the idea

Reveal a hidden field, move the visual pointer, change and dismiss markup, and let a timed note fade. Repeat with reduced motion. Confirm stale and repeated calls cause no unexpected changes. Try the same command on a table and a card with the same field identity. Use the [developer inspector](01-declarative-annotations.md#9-ai-inspection-mode-for-development) to check the targets without a model call.
