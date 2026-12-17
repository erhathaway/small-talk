// A durable model step may retain only the error name and message. Inspect
// those locally and send just the category across the persistence boundary.
import type { AiFailure } from "../../types/ai-conversations";

export function aiClassifyFailure(error: unknown): AiFailure {
  const seen = new Set<unknown>();
  while (error && !seen.has(error)) {
    seen.add(error);
    const info = error as {
      name?: string;
      message?: string;
      statusCode?: number;
      status?: number;
      code?: string;
      type?: string;
      cause?: unknown;
    };
    const status = info.statusCode ?? info.status;
    const hint =
      typeof error === "string"
        ? error
        : [info.name, info.message, info.code, info.type].join(" ");
    if (
      status === 402 ||
      /quota|insufficient[_ ](?:funds|credits|balance)|out of credits|budget exceeded|payment required|no remaining credits/i.test(
        hint,
      )
    )
      return "quota";
    if (status === 429 || /rate.?limit|too many requests/i.test(hint))
      return "rate_limit";
    if (
      status === 401 ||
      status === 403 ||
      /authentication|invalid api key|unauthorized|forbidden|accesspolicydenied|api key is missing/i.test(
        hint,
      )
    )
      return "credentials";
    if (status === 404 || /model.?not.?found|unknown model/i.test(hint))
      return "model";
    if (status === 408 || status === 504 || /timeout|timed out/i.test(hint))
      return "timeout";
    if (
      (status && status >= 500) ||
      /unavailable|overloaded|internalservererror|faileddependency|fetch failed|ECONNRESET|ENOTFOUND|bad gateway/i.test(
        hint,
      )
    )
      return "unavailable";
    error = info.cause;
  }
  return "unknown";
}
