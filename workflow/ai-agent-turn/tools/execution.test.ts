// Check what the assistant can retry and what survives a chat reload.
import { expect, test } from "bun:test";
import { aiToolFailure } from "../../../types/ai-tools";
import { aiTurnText } from "./execution";

test("retryable failures stop after three retries and permanent failures stop immediately", () => {
  for (const code of [
    "timeout",
    "unavailable",
    "workflow",
    "truncated",
    "rate_limit",
    "evidence",
  ]) {
    expect(aiToolFailure(code, 2).retryable).toBe(true);
    expect(aiToolFailure(code, 3).retryable).toBe(false);
  }
  for (const code of [
    "quota",
    "credentials",
    "cancelled",
    "model",
    "unknown",
    null,
  ]) {
    expect(aiToolFailure(code, 0).retryable).toBe(false);
  }
});

test("retain progress and synthesis without exposing the background skip instruction", () => {
  expect(
    aiTurnText([
      { text: "First finding." },
      { text: "" },
      { text: "Final answer." },
    ]),
  ).toBe("First finding.\n\nFinal answer.");
  expect(aiTurnText([{ text: "SKIP" }], true)).toBe("");
  expect(aiTurnText([{ text: "SKIP" }])).toBe("SKIP");
});
