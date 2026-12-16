/** Exercise the exact retry budgets without waiting or sending paid prompts. */
import { expect, test } from "bun:test";
import { FatalError, RetryableError } from "workflow";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pdfJob } from "../../types/pdf-workflow";
import { progress } from "../../types/extraction-run";
import { read } from "./artifacts";
import { modelFailure, retryPlan } from "./retries";
import { extractSlot, reviewImage } from "./steps";

test("the SDK gets three delayed retries at most and a smaller budget for images", async () => {
  const job = pdfJob.parse({
    dir: "demo",
    file: "sample.pdf",
    documentId: "sample",
    sha256: "a".repeat(64),
    models: ["demo"],
    visualModel: "demo",
    source: { mode: "live" },
  });
  const error = { statusCode: 503 };
  expect(extractSlot.maxRetries).toBe(3);
  expect(reviewImage.maxRetries).toBe(1);
  for (const [i, delay] of [5000, 15000, 45000].entries()) {
    const attempt = i + 1;
    const plan = retryPlan(error, attempt, 4);
    expect(plan.delayMs).toBeGreaterThanOrEqual(delay);
    expect(plan.delayMs).toBeLessThan(delay + 1000);
    await expect(
      modelFailure(job, 1, 1, error, { attempt, maxAttempts: 4 }),
    ).rejects.toBeInstanceOf(RetryableError);
  }
  expect(
    await modelFailure(job, 1, 1, error, { attempt: 4, maxAttempts: 4 }),
  ).toBe("Gateway unavailable");
  expect(
    await modelFailure(job, 1, undefined, error, {
      attempt: 2,
      maxAttempts: 2,
    }),
  ).toBe("Gateway unavailable");
});

test("a provider delay is honored even when the HTTP headers are wrapped", () => {
  const now = Date.UTC(2026, 0, 1);
  const limited = (delay: string) =>
    retryPlan(
      { statusCode: 429, cause: { responseHeaders: { "Retry-After": delay } } },
      1,
      4,
      now,
    );
  expect(limited("12").delayMs).toBe(12000);
  expect(limited(new Date(now + 60000).toUTCString()).delayMs).toBe(60000);
  expect(limited("301").delayMs).toBeNull();
  expect(limited("invalid").delayMs).toBeGreaterThanOrEqual(5000);
});

test("permanent failures stop immediately and timeouts and invalid output get one retry", () => {
  for (const statusCode of [400, 401, 402, 403, 404, 422])
    expect(
      retryPlan({ statusCode, isRetryable: true }, 1, 4).delayMs,
    ).toBeNull();
  for (const error of [
    { name: "TimeoutError" },
    { statusCode: 408 },
    { statusCode: 504 },
    { name: "AI_NoObjectGeneratedError" },
  ]) {
    expect(retryPlan(error, 1, 4).limit).toBe(2);
    expect(retryPlan(error, 2, 4).delayMs).toBeNull();
  }
  expect(
    retryPlan({ cause: { code: "ECONNRESET" } }, 1, 4).delayMs,
  ).toBeGreaterThan(0);
  expect(retryPlan(new Error("private text"), 1, 4).delayMs).toBeNull();
  expect(
    progress.safeParse({ stage: "retrying", reason: "private text" }).success,
  ).toBe(false);
});

test("missing and corrupt files stop immediately while other I/O errors reach the SDK", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pdf-errors-"));
  try {
    const file = join(dir, "index.json");
    await expect(read(file)).rejects.toBeInstanceOf(FatalError);
    await writeFile(file, "{");
    await expect(read(file)).rejects.toBeInstanceOf(FatalError);
    await expect(read(dir)).rejects.toMatchObject({ code: "EISDIR" });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("the SDK may strip the HTTP status from a credential error", () => {
  const rejected = retryPlan({ name: "GatewayAuthenticationError" }, 1, 4);
  expect(rejected.reason).toBe("Gateway authentication failed");
  expect(rejected.delayMs).toBeNull();
  expect(
    progress.parse({ stage: "read-failed", reason: rejected.reason }).reason,
  ).toBe(rejected.reason);
});

test("a synthetic Gateway 500 preserves the underlying network error and timeout budget", () => {
  const wrapped = (code: string) => ({
    statusCode: 500,
    isRetryable: true,
    cause: { cause: { code } },
  });
  expect(retryPlan(wrapped("ECONNRESET"), 1, 4).reason).toBe(
    "Network interruption",
  );
  for (const code of [
    "ETIMEDOUT",
    "UND_ERR_CONNECT_TIMEOUT",
    "UND_ERR_BODY_TIMEOUT",
  ]) {
    expect(retryPlan(wrapped(code), 1, 4).reason).toBe("Request timed out");
    expect(retryPlan(wrapped(code), 2, 4).delayMs).toBeNull();
  }
  expect(
    retryPlan({ statusCode: 403, cause: { name: "TimeoutError" } }, 1, 4)
      .delayMs,
  ).toBeNull();
});
