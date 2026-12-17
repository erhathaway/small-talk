// All repeatable interactive tools share a per-turn budget by operation
// and input. Coalesce parallel duplicates and reuse a successful result.
import { aiToolFailure } from "../../../types/ai-tools";
import { aiClassifyFailure } from "../../ai-shared/failure";

export function aiRepeatableTool<Input, Output>(
  execute: (input: Input) => Promise<Output>,
  refresh = false,
) {
  const calls = new Map<
    string,
    {
      retries: number;
      result: Promise<Output | ReturnType<typeof aiToolFailure>>;
      retryable: boolean;
    }
  >();
  return async (input: Input) => {
    const key = JSON.stringify(input);
    const prior = calls.get(key);
    if (prior && !prior.retryable) return prior.result;
    const retries = prior ? prior.retries + 1 : 0;
    const call = {
      retries,
      retryable: false,
      result: execute(input)
        .then((output) => {
          if (refresh) calls.delete(key);
          return output;
        })
        .catch((error) => {
          const failure = aiToolFailure(aiClassifyFailure(error), retries);
          call.retryable = failure.retryable;
          return failure;
        }),
    };
    calls.set(key, call);
    return call.result;
  };
}

// Retain the same provider-facing text that streamed between model steps.
// Tool arguments, hidden reasoning and raw results stay outside history.
export function aiTurnText(
  steps: readonly { text: string }[],
  background = false,
) {
  return steps
    .map((step) => step.text.trim())
    .filter((text) => text && (!background || text !== "SKIP"))
    .join("\n\n");
}
