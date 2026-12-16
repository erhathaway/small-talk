# Experiment 2 — Luna and Terra

**Hypothesis.** A Terra slot may resolve visually complex fields that multiple Luna calls misread together. Compare it against the same verified PDF evidence before choosing a default.

## Candidate settings

Use high reasoning effort for each call. Keep the three slots independently configurable through [AI Gateway](../../01-architecture.md#environment-configuration).

| Slot | Baseline | Mixed run |
|---|---|---|
| 1 | GPT-6 Luna | GPT-6 Luna |
| 2 | GPT-6 Luna | GPT-6 Luna |
| 3 | GPT-6 Luna | GPT-6.1 Terra |

Candidate mixed configuration for the root `.env.local`:

```dotenv
AI_MODEL_EXTRACTION_1=openai/gpt-6-luna
AI_MODEL_EXTRACTION_2=openai/gpt-6-luna
AI_MODEL_EXTRACTION_3=openai/gpt-6.1-terra
```

Check the [Luna](https://vercel.com/ai-gateway/models/openai/gpt-6-luna) and [Terra](https://vercel.com/ai-gateway/models/openai/gpt-6.1-terra) listings for current availability and pricing. Confirm PDF input, structured output, and high reasoning support on the selected route before testing. The design also permits models from different vendors.

## Trial

1. Fix the PDF, primary page, surrounding context, schema, and prompt. Use 322000 page 2 for exact strings and a visually dense page from 123638 for layout.
2. Make independent requests for the three baseline slots. Never copy one Luna answer into another slot.
3. Keep slots 1 and 2 fixed and change only slot 3. Reuse matching responses for the unchanged slots to isolate the comparison.
4. Compare field accuracy, cited locations, missing observations, latency, and input size. Inspect every disagreement against the PDF. Replay reconciliation locally while adjusting comparison rules.

Prefer a mixed configuration only if it improves verified results on the relevant cases. If all models agree on an incorrect value, keep the case as a regression example. A small fixture trial cannot establish general model accuracy.
