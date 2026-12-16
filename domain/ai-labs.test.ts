// Synthetic measurements exercise the arithmetic independently of model
// responses. The ownership and refresh checks use the real checkout database.
import { test, expect } from "bun:test";
import { connect } from "../db/connection";
import { localUrl } from "../db/local";
import { resolveUser } from "./access";
import { saveClient, deleteClient } from "./clients";
import { aiConversations } from "./ai-conversations";
import { clientReports } from "./reports";
import { aiCompareSeries } from "./ai-comparisons";
import { aiClientRead } from "./ai-client";
import { aiReadLabs, aiSourceEvidence } from "./ai-labs";
import { aiPublicQuestion } from "./ai-public-question";
import { aiReading } from "../types/ai-labs";
import { aiAnswer } from "../workflow/ai-agent-turn/evidence";

function result(date: string, value: string, unit = "ng/mL") {
  const field = (value: string) => ({
    status: "reported",
    value,
    sourceIds: [value],
  });
  const fields = {
    name: field("Ferritin"),
    value: field(value),
    unit: field(unit),
    referenceRange: field("15–150"),
    laboratory: field("Synthetic lab"),
    collected: field(date),
    specimen: field("Serum"),
  };
  return aiReading.parse({
    ...fields,
    extractionId: crypto.randomUUID(),
    reportId: "r",
    observationId: "o",
    role: "current",
    panel: { status: "missing" },
    date,
    flag: { status: "missing" },
    sources: Object.values(fields).map((f) => ({
      id: f.value,
      text: f.value,
      page: 1,
      verification: "native_text",
    })),
  });
}

test("compare reported endpoints in collection order and preserve field evidence", () => {
  const rows = [
    result("2026-09-01", "18"),
    result("2025-03-01", "64"),
    result("2026-03-01", "32"),
    result("2025-09-01", "48"),
  ];
  expect(aiReading.safeParse({ ...rows[0], sources: [] }).success).toBe(false);
  expect(
    aiReading.safeParse({
      ...rows[0],
      value: { ...rows[0].value, value: "78" },
    }).success,
  ).toBe(false);
  const change = aiCompareSeries("Ferritin", rows);
  expect(change).toMatchObject({
    comparable: true,
    absoluteChange: -46,
    percentageChange: -71.875,
    direction: "decreasing",
  });
  const answer = aiAnswer([
    {
      text: "The reading was 99.\nThe series declined.",
      toolResults: [
        {
          toolName: "aiCompareObservations",
          output: { evidence: { readings: rows, changes: [change] } },
        },
      ],
    },
  ]);
  expect(answer.text).toBe("The series declined.");
  expect(answer.evidence?.readings).toEqual(rows);
  expect(
    aiCompareSeries("Ferritin", [
      rows[1],
      result("2026-09-01", "0.018", "mg/L"),
    ]).absoluteChange,
  ).toBeCloseTo(-46);
  expect(
    aiCompareSeries("Ferritin", [result("2024-01-01", "0"), rows[0]])
      .percentageChange,
  ).toBeUndefined();
});

test("avoid false trends for incompatible, conflicting and uncertain results", () => {
  const first = result("2025-01-01", "65"),
    next = result("2026-01-01", "29");
  for (const row of [
    result("2026-01-01", "<0.15"),
    result("2026-01-01", "42", "nmol/L"),
    result("2025-01-01", "29"),
    { ...next, date: undefined },
    { ...next, value: { status: "unreadable" as const, sourceIds: [] } },
  ]) {
    expect(aiCompareSeries("Ferritin", [first, row]).comparable).toBe(false);
  }
  expect(aiCompareSeries("Ferritin", [first, next], false).comparable).toBe(
    false,
  );
  expect(
    aiCompareSeries("Ferritin", [first, { ...first, role: "historical" }, next])
      .absoluteChange,
  ).toBe(-36);
});

test("web objectives reject profile details, exact readings and contact information", () => {
  const client = {
    displayName: "Demo Riley",
    context: { birthDate: "1990-04-11", notes: "Commutes by bicycle" },
  };
  for (const question of [
    "Riley's labs",
    "Birth date 1990-04-11",
    "Commutes by bicycle",
    "A1c 4.9%",
    "18 ng/mL",
    "name@example.org",
  ]) {
    expect(aiPublicQuestion(question, client)).toBe(false);
  }
  expect(aiPublicQuestion("Ferritin in adults aged 40–49", client)).toBe(true);
});

test.skipIf(process.env.REPORT_TEST_DATABASE_URL !== localUrl)(
  "overview refresh uses the thread owner and rejects another client's version",
  async () => {
    const db = connect(localUrl);
    const user = await resolveUser(db, { role: "admin" });
    if (!user) throw new Error("Seed local users");
    const profile = {
      displayName: "Synthetic profile",
      context: { fields: [], notes: "Original" },
    };
    const a = await saveClient(db, user, profile),
      b = await saveClient(db, user, profile);
    if (!a || !b) throw new Error("Missing client");
    try {
      const thread = await aiConversations(db, user, a.id).create();
      if (!thread) throw new Error("Missing thread");
      const upload = await clientReports(db, user, b.id).upload({
        filename: "private.pdf",
        storage: "local",
        sha256: "b".repeat(64),
      });
      const extractionId = upload!.run.id;
      expect(
        await aiClientRead(db, thread.id, "overview", extractionId),
      ).toMatchObject({
        notes: [{ content: "Original" }],
        labs: [],
        selectedExtractionId: undefined,
      });
      expect(await aiReadLabs(db, thread.id, { extractionId })).toEqual({
        unavailable: true,
      });
      expect(
        await aiSourceEvidence(db, thread.id, {
          extractionId,
          sourceIds: ["unrelated"],
        }),
      ).toBeUndefined();
      await saveClient(
        db,
        user,
        { ...profile, context: { fields: [], notes: "Revised" } },
        a.id,
      );
      expect(await aiClientRead(db, thread.id, "note")).toMatchObject({
        note: { content: "Revised" },
      });
      await deleteClient(db, user, a.id);
      await expect(aiClientRead(db, thread.id, "overview")).rejects.toThrow(
        "Conversation unavailable",
      );
    } finally {
      await deleteClient(db, user, a.id);
      await deleteClient(db, user, b.id);
      await db.$client.end();
    }
  },
);
