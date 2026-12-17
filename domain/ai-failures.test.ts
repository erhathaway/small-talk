// Verify the diagnostic vocabulary independently of provider availability.
import { test, expect } from "bun:test";
import { aiFailureMessage } from "./ai-failures";
import { aiClassifyFailure } from "../workflow/ai-shared/failure";

test("failure categories keep provider details off non-admin responses", () => {
  for (const [label, code] of [
    ["quota_for_entity_exceeded", "quota"],
    ["GatewayRateLimitError", "rate_limit"],
    ["GatewayAuthenticationError", "credentials"],
    ["Service Unavailable", "unavailable"],
    ["GatewayModelNotFoundError", "model"],
    ["Unrecognized error", "unknown"],
  ] as const) {
    expect(aiClassifyFailure(label)).toBe(code);
    expect(aiFailureMessage(code, false)).toBe(
      aiFailureMessage("unknown", false),
    );
    expect(aiFailureMessage(code, true)).not.toContain(label);
  }
  expect(aiFailureMessage("quota", true)).toContain("budget");
  expect(aiFailureMessage("unavailable", true)).toContain("unavailable");
  expect(aiFailureMessage("untrusted upstream body", true)).toBe(
    aiFailureMessage("unknown", true),
  );
});
