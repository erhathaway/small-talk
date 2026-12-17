// The main assistant decides whether another attempt would help. Only
// operations safe to repeat may opt in to this policy.
import { z } from "zod";

export const aiMaxToolRetries = 3;
export const aiRetryRequest = z.strictObject({ jobId: z.uuid() });

export function aiToolFailure(code: string | null, retries: number) {
  // Pass enough context for recovery decisions without account diagnostics.
  const reasons: Record<string, string> = {
    timeout: "request timed out",
    unavailable: "temporarily unavailable",
    workflow: "worker stopped before saving",
    truncated: "incomplete response",
    evidence: "missing evidence",
    rate_limit: "temporary throttling",
  };
  const retryable = !!code && Object.hasOwn(reasons, code);
  return {
    status: "failed" as const,
    retryable: retryable && retries < aiMaxToolRetries,
    retries,
    reason: retryable ? reasons[code] : "cannot retry",
  };
}
