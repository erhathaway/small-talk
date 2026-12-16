/**
 * A retry repeats one reader's request for one page. It never adds a vote.
 * The Workflow SDK schedules the wait and counts attempts, including any
 * attempts already spent reading or saving files in this step. The AI SDK
 * has its own retries disabled so these limits cannot multiply.
 */
import { getStepMetadata, RetryableError } from "workflow";
import type { Progress } from "../../types/extraction-run";
import type { PdfJob } from "../../types/pdf-workflow";
import { publish } from "./progress";

// The Gateway can wrap the original HTTP error. Inspect only known fields
// and keep request bodies, headers and model-generated text out of Activity.
function details(error: unknown) {
  let status: number | undefined, retryAfter: string | undefined;
  let timeout = false,
    invalid = false,
    network = false,
    authentication = false,
    retryable = false;
  for (
    let depth = 0;
    depth < 5 && error && typeof error === "object";
    depth++
  ) {
    if ("statusCode" in error && typeof error.statusCode === "number")
      status ??= error.statusCode;
    if (
      "responseHeaders" in error &&
      error.responseHeaders &&
      typeof error.responseHeaders === "object"
    ) {
      for (const [key, value] of Object.entries(error.responseHeaders))
        if (key.toLowerCase() === "retry-after" && typeof value === "string")
          retryAfter = value.trim();
    }
    if ("name" in error) {
      // The AI SDK replaces a 401 with a new error that has no HTTP status.
      if (error.name === "GatewayAuthenticationError") authentication = true;
      if (error.name === "TimeoutError" || error.name === "AbortError")
        timeout = true;
      if (
        error.name === "AI_NoObjectGeneratedError" ||
        error.name === "AI_NoOutputGeneratedError"
      )
        invalid = true;
    }
    if ("isRetryable" in error && error.isRetryable === true) retryable = true;
    // A connection failure can arrive wrapped in a synthetic Gateway 500.
    // Use the inner transport code to recognize shorter timeout budgets.
    if ("code" in error && typeof error.code === "string") {
      if (
        [
          "ETIMEDOUT",
          "UND_ERR_CONNECT_TIMEOUT",
          "UND_ERR_HEADERS_TIMEOUT",
          "UND_ERR_BODY_TIMEOUT",
        ].includes(error.code)
      )
        timeout = true;
      if (
        [
          "ECONNRESET",
          "ECONNREFUSED",
          "EAI_AGAIN",
          "ENOTFOUND",
          "UND_ERR_SOCKET",
        ].includes(error.code)
      )
        network = true;
    }
    error = "cause" in error ? error.cause : undefined;
  }
  return {
    status,
    retryAfter,
    timeout,
    invalid,
    network,
    authentication,
    retryable,
  };
}

export function retryPlan(
  error: unknown,
  attempt: number,
  maxAttempts: number,
  now = Date.now(),
): {
  reason: NonNullable<Progress["reason"]>;
  delayMs: number | null;
  limit: number;
} {
  const {
    status,
    retryAfter,
    timeout,
    invalid,
    network,
    authentication,
    retryable,
  } = details(error);
  // The SDK starts counting at 1. A timeout may already have cost money.
  // A malformed answer gets one fresh reading, never an extra vote.
  let reason: NonNullable<Progress["reason"]>;
  let limit = maxAttempts;
  if (authentication)
    return { reason: "Gateway authentication failed", delayMs: null, limit };
  if (
    status &&
    status >= 400 &&
    status < 500 &&
    status !== 429 &&
    status !== 408
  )
    return { reason: "Request rejected", delayMs: null, limit };
  if (status === 429) reason = "Rate limited";
  else if (status === 408 || status === 504 || timeout) {
    reason = "Request timed out";
    limit = Math.min(limit, 2);
  } else if (invalid) {
    reason = "Invalid model output";
    limit = Math.min(limit, 2);
  } else if (network) reason = "Network interruption";
  else if (status && status >= 500) reason = "Gateway unavailable";
  else if (retryable) reason = "Network interruption";
  else return { reason: "Model request failed", delayMs: null, limit };
  if (attempt >= limit) return { reason, delayMs: null, limit };

  // Retry-After can be seconds or a date. Don't retry earlier than requested,
  // and don't leave a demo run waiting on a very long provider cooldown.
  const requested = retryAfter
    ? /^\d+$/.test(retryAfter)
      ? Number(retryAfter) * 1000
      : Date.parse(retryAfter) - now
    : 0;
  if (requested > 300_000)
    return {
      delayMs: null,
      limit,
      reason: "Provider cooldown exceeds five minutes",
    };
  const backoff = [5000, 15000, 45000][attempt - 1] ?? 45000;
  const delayMs = Math.max(
    backoff + Math.floor(Math.random() * 1000),
    Number.isNaN(requested) ? 0 : requested,
  );
  return { reason, delayMs, limit };
}

// A required reader fails the run when it cannot recover. An optional
// image check instead returns a reason to save alongside the page.
export async function modelFailure(
  job: PdfJob,
  page: number,
  slot: number | undefined,
  error: unknown,
  {
    attempt,
    maxAttempts,
  }: Pick<
    ReturnType<typeof getStepMetadata>,
    "attempt" | "maxAttempts"
  > = getStepMetadata(),
) {
  const { reason, delayMs, limit } = retryPlan(error, attempt, maxAttempts);
  const retryAt = delayMs === null ? undefined : Date.now() + delayMs;
  await publish(job, {
    stage: retryAt ? "retrying" : slot ? "read-failed" : "review-failed",
    page,
    slot,
    reason,
    attempt,
    maxAttempts: limit,
    retryAt,
  }).catch(() => {
    // A broken activity stream must not turn a permanent error into
    // another paid request or replace a provider's requested delay.
  });
  if (retryAt)
    throw new RetryableError(reason, { retryAfter: new Date(retryAt) });
  return reason;
}
