// Resolve diagnostics on the server for the current reader. Raw provider
// messages and exception payloads never enter a conversation response.
import { aiFailure, type AiFailure } from "../types/ai-conversations";
const detail: Record<AiFailure, string> = {
  evidence: "Web search returned no verifiable search result or source URL.",
  quota:
    "AI Gateway credits or budget exhausted. Check the project and key limits.",
  rate_limit: "AI Gateway rate limit reached. Wait before retrying.",
  credentials:
    "AI Gateway rejected authentication or access. Check credentials and model permissions.",
  model: "AI Gateway could not find the configured model.",
  timeout: "The model request timed out.",
  unavailable: "AI Gateway or the upstream model is unavailable.",
  truncated: "The model stopped before completing the reply.",
  cancelled: "The reply workflow was cancelled.",
  workflow: "The reply workflow failed before saving a result.",
  unknown: "The reply failed without a recognized error code.",
};

export function aiFailureMessage(code: unknown, admin: boolean) {
  const category = aiFailure.catch("unknown").parse(code);
  if (admin) return detail[category];
  return category === "cancelled"
    ? "The reply was cancelled."
    : "Small Talk couldn’t complete this reply. Try again or contact your administrator.";
}
